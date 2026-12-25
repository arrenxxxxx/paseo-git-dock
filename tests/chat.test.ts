import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { source, splitChat, chatSettings, appendDiff } from "../shared/chat";
import { git } from "../server/git";
import { readChat } from "../server/chat";
import contribute from "../index.server";

test("chat: opt-in only and other agent instructions survive", async () => {
  let hook: any, after: any;
  const values = chatSettings.schema.parse({});
  let manual: any;
  const rows: any[] = [];
  const context = {
    agent: { id: "current" },
    paseo: {
      agents: { ref: (id: string) => ({ timeline: { append: async (row: any) => rows.push({ id, row }) } }) },
    },
  };
  contribute({
    registerSettings: () => ({ read: async () => ({ status: "ready", values }) }),
    handle: (contract: unknown, handler: Function) => {
      if (contract === appendDiff) manual = handler;
    },
    addHook: (name: string, fn: Function) => {
      if (name === "agent.turn.after") after = fn;
      if (name === "agent.open.before") hook = fn;
    },
  } as any);
  const request = {
    workspaceId: "w",
    purpose: "interactive",
    tools: [{ name: "other" }],
    capabilities: { tools: true, disabledTools: [] },
    appendSystemPrompt: ["original"],
  };
  assert.equal(await hook({ request }), request);
  await manual({ agentId: "current", source: { target: "staged" } }, context);
  assert.equal(rows[0].row.data.target, "staged");
  values.enabled = true;
  const opened = await hook({ request });
  assert.deepEqual(opened.appendSystemPrompt, ["original"]);
  assert.deepEqual(
    opened.tools.map((t: any) => t.name),
    ["other", "show_git_diff"],
  );
  const tool = opened.tools[1];
  await tool.execute(tool.input.parse({}), context);
  await tool.execute({ repo: "sub", commit: "452597c5" }, context);
  const completed = { agent: context.agent, outcome: { kind: "completed" } };
  await after({ ...completed, agent: { id: "other" } }, context);
  assert.equal(rows.length, 1);
  await after(completed, context);
  await after(completed, context);
  await tool.execute({}, context);
  await after({ ...completed, outcome: { kind: "canceled" } }, context);
  await after(completed, context);
  assert.equal(rows[1].id, "current");
  assert.equal(rows[1].row.kind, "dock-diff");
  assert.deepEqual(rows[1].row.data, { target: "uncommitted" });
  assert.deepEqual(rows[2].row.data, { repo: "sub", commit: "452597c5" });
  assert.notEqual(rows[1].row.id, rows[2].row.id);
  assert((await tool.execute({ target: "staged", commit: "452597c5" }, context)).isError);
  for (const extra of [
    { background: true },
    { purpose: "history" },
    { workspaceId: null },
    { capabilities: { tools: false } },
    { capabilities: { tools: true, disabledTools: ["show_git_diff"] } },
  ]) {
    const other = { ...request, ...extra };
    assert.equal(await hook({ request: other }), other);
  }
  values.enabled = false;
  assert((await tool.execute({}, context)).isError);
  assert.equal(rows.length, 3);
});
test("chat: parse standalone blocks, preserve prose and leave Gen UI alone", () => {
  const block = '```git-dock\n{"target":"uncommitted"}\n```';
  assert.deepEqual(
    splitChat("before\n" + block + "\nafter\n" + block)?.items.map((i) => i.kind),
    ["dock-text", "dock-diff", "dock-text", "dock-diff"],
  );
  for (const msg of [
    block.slice(0, -1),
    block + "\n```ui\nCard()\n```",
    "\n````md\n" + block + "\n````",
    block.replace("uncommitted", "bad"),
  ])
    assert.equal(splitChat(msg), undefined);
  for (const bad of [
    { commit: "--help" },
    { patchFile: "../a.patch" },
    { target: "staged", paths: ["/tmp/a"] },
  ])
    assert(!source.safeParse(bad).success);
});
test("chat: live, staged, untracked, commits, comparisons and repo patches", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "dock-chat-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const g = (...args: string[]) => git(dir, ...args);
  const write = (text: string) => writeFile(join(dir, "a"), text + "\n");
  await g("init");
  await write("base");
  await g("add", "a");
  const commit = async () => {
    await g(
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.org",
      "-c",
      "commit.gpgsign=false",
      "commit",
      "-m",
      "test",
    );
    return (await g("rev-parse", "HEAD")).trim();
  };
  const from = await commit();
  assert.deepEqual((await readChat(dir, { commit: from })).files, [
    { path: "a", status: "A", added: 1, deleted: 0 },
  ]);
  await write("staged");
  await g("add", "a");
  await write("current");
  await writeFile(join(dir, "新 文件"), "new\n");
  const live = { target: "uncommitted" } as const;
  assert.deepEqual(
    (await readChat(dir, live)).files?.map((f) => [f.status, f.path]),
    [
      ["M", "a"],
      ["?", "新 文件"],
    ],
  );
  assert.match((await readChat(dir, live, "新 文件")).text!, /\+new/);
  assert.match((await readChat(dir, live, "a")).text!, /\+current/);
  assert.match((await readChat(dir, { target: "staged" }, "a")).text!, /\+staged/);
  const to = await commit();
  assert.equal((await readChat(dir, { commit: to.slice(0, 9) })).to, to);
  const comparison = await readChat(dir, { from: from.slice(0, 9), to: to.slice(0, 9) });
  assert.deepEqual([comparison.from, comparison.to], [from, to]);
  const patch = (await readChat(dir, { commit: to.slice(0, 9) }, "a")).text!;
  assert.match(patch, /\+staged/);
  assert.equal((await readChat(dir, { from, to }, "a")).text, patch);
  await writeFile(join(dir, "a.patch"), patch);
  assert.deepEqual((await readChat(dir, { patchFile: "a.patch" })).files, [
    { status: "M", path: "a", added: 1, deleted: 1 },
  ]);
  await symlink("a.patch", join(dir, "b.patch"));
  await assert.rejects(readChat(dir, { patchFile: "b.patch" }));
});

test("chat: directory filters include descendants but exclude similarly named siblings", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "dock-paths-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await git(dir, "init");
  const nested = "cloudbank-ags/src/a";
  const sibling = "cloudbank-ags-api/b";
  await mkdir(join(dir, "cloudbank-ags/src"), { recursive: true });
  await mkdir(join(dir, "cloudbank-ags-api"));
  await writeFile(join(dir, nested), "nested\n");
  await writeFile(join(dir, sibling), "other\n");
  const live = source.parse({ target: "uncommitted", paths: ["cloudbank-ags"] });
  assert.deepEqual((await readChat(dir, live)).files?.map((f) => f.path), [nested]);
  assert.match((await readChat(dir, live, nested)).text!, /\+nested/);
  await assert.rejects(readChat(dir, live, sibling), /Invalid file selection/);
  await git(dir, "add", ".");
  await writeFile(join(dir, "a.patch"), await git(dir, "diff", "--cached"));
  const patch = source.parse({ patchFile: "a.patch", paths: ["cloudbank-ags/"] });
  assert.deepEqual((await readChat(dir, patch)).files?.map((f) => f.path), [nested]);
  assert.match((await readChat(dir, patch, nested)).text!, /\+nested/);
  assert.deepEqual((await readChat(dir, { ...live, paths: ["cloudbank-*"] })).files, []);
  assert.deepEqual((await readChat(dir, { ...live, paths: [sibling] })).files?.map((f) => f.path), [sibling]);
});
