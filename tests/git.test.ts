import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, readFile, rm, symlink, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { apply } from "../server/actions";
import { logGraph } from "../client/log-graph";
import { splitPatch, withContext } from "../client/diff-model";
import {
  git,
  changes,
  discover,
  resolveRepo,
  history,
  references,
  status,
  diff,
  diffBase,
  digest,
} from "../server/git";
import { run, patch, type Operation } from "../shared/api";
import { discovery } from "../shared/discovery";
import contribute from "../index.server";

async function setup(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), "dock-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dir = join(root, "repo one");
  await mkdir(dir);
  const g = (...args: string[]) => git(dir, ...args);
  await g("init", "-b", "main");
  for (const [k, v] of [
    ["user.name", "Test"],
    ["user.email", "test@example.com"],
    ["commit.gpgsign", "false"],
    ["core.hooksPath", "/dev/null"],
  ])
    await g("config", k, v);
  const write = (path: string, text: string) => writeFile(join(dir, path), text);
  const state = () => status(dir, "repo one");
  async function act(op: Operation) {
    const { head, current, repo } = await state();
    return apply(dir, run.input.parse({ op, repo, current, head, workspaceId: "test" }));
  }
  const file = "a 中文 file.txt";
  await write(file, "base\n");
  return { file, root, dir, g, write, state, act };
}
test("scan depth skips empty .git directories but stops at repositories and worktrees", async (t) => {
  const { root, dir, g } = await setup(t);
  await g("add", ".");
  await g("commit", "-m", "base");
  await git(root, "init", "repo one/hidden");
  await git(root, "init", "team/app");
  await git(root, "init", "team/app/hidden");
  await git(root, "init", "team/sub/app");
  await g("worktree", "add", "--detach", join(root, "team/linked"), "HEAD");
  await git(root, "init", "team/linked/hidden");
  await symlink(join(root, "team"), join(root, "alias"), "dir");
  await mkdir(join(root, ".git"));
  await mkdir(join(root, "team/.git"));
  await assert.rejects(resolveRepo(root, "."), /Repository no longer available/);

  const handlers = new Map<string, Function>();
  const settings = discovery.schema.parse({ depths: { shallow: 0, medium: 2, deep: 4 } });
  contribute({
    addHook: () => {},
    registerSettings: () => ({ read: async () => ({ status: "ready", values: settings }) }),
    handle: (rpc: { name: string }, handle: Function) => handlers.set(rpc.name, handle),
  } as any);
  const context = { paseo: { workspaces: { ref: () => ({ refresh: () => ({ workspaceDirectory: root }) }) } } };
  async function ids(workspaceId: string) {
    const rows = await handlers.get("dock.scan")!({ workspaceId }, context);
    return rows.map((r: { repo: string }) => r.repo).sort();
  }
  assert.deepEqual(await ids("shallow"), []);
  assert.deepEqual(await ids("default"), ["repo one"]);
  assert.deepEqual(await ids("medium"), ["repo one", "team/app", "team/linked"]);
  assert.deepEqual(await ids("deep"), ["repo one", "team/app", "team/linked", "team/sub/app"]);
  assert.deepEqual((await discover(dir, 4)).map((r) => r.repo), ["."]);
  const read = (workspaceId: string) => handlers.get("dock.refs")!({ workspaceId, repo: "team/app" }, context);
  assert.deepEqual((await read("medium")).branches, []);
  await assert.rejects(read("default"), /Invalid repository/);
  settings.defaultDepth = 2;
  assert.deepEqual(await ids("default"), ["repo one", "team/app", "team/linked"]);
  assert.deepEqual((await read("default")).branches, []);
  assert.deepEqual(await ids("shallow"), []);
  await assert.rejects(read("shallow"), /Invalid repository/);
  for (const id of ["team/app/hidden", "team/linked/hidden", "alias/app", "team/../repo one", "/team/app"])
    await assert.rejects(resolveRepo(root, id, 4), /Invalid repository/);
});
test("folder rollback preflights every path and restores from the index", async (t) => {
  const { dir, file, g, write, act } = await setup(t);
  const deleted = "skills/a/test.py", edited = "skills/[demo].txt";
  await mkdir(join(dir, "skills/a"), { recursive: true });
  await write(deleted, "original");
  await write(edited, "base");
  await g("add", ".");
  await g("commit", "-m", "initial");
  await write(edited, "staged");
  await g("add", "--", edited);
  await write(edited, "working");
  await rm(join(dir, "skills/a"), { recursive: true });
  await write("skills/new", "untracked");
  await write(file, "outside");
  const paths = [deleted, edited];
  const preview = () => inspect(dir, { kind: "restoreVersion", paths });
  const version = await preview();
  await write(edited, "external");
  await assert.rejects(act({ kind: "restorePaths", paths, version }), /stale/);
  await assert.rejects(readFile(join(dir, deleted)), { code: "ENOENT" });
  await assert.rejects(act({ kind: "restorePaths", paths: ["skills/new"], version }), /stale/);
  await act({ kind: "restorePaths", paths, version: await preview() });
  assert.equal(await readFile(join(dir, deleted), "utf8"), "original");
  assert.equal(await readFile(join(dir, edited), "utf8"), "staged");
  assert.equal(await g("show", ":" + edited), "staged");
  assert.equal(await readFile(join(dir, "skills/new"), "utf8"), "untracked");
  assert.equal(await readFile(join(dir, file), "utf8"), "outside");
});
test("workspace scope, unborn branch, untracked, partial staging and stale restore", async (t) => {
  const { root, dir, file, state, act, write, g } = await setup(t);
  await symlink(dir, join(root, "alias"), "dir");
  assert.equal((await discover(root)).length, 1);
  await assert.rejects(resolveRepo(root, "alias"));
  await assert.rejects(resolveRepo(root, "../x"));
  assert(!patch.input.safeParse({ workspaceId: "w", repo: ".", path: "../x", staged: false }).success);
  assert.equal((await state()).current, "main");
  assert.match(await diff(dir, file, false), /\+base/);
  await act({ kind: "stage", paths: [file] });
  await act({ kind: "unstage", paths: [file] });
  assert.equal((await state()).files[0].status, "??");
  await act({ kind: "stage", paths: [file] });
  await act({ kind: "commit", message: "initial", index: (await state()).index });
  const first = (await state()).head;
  assert.deepEqual(await changes(dir, { mode: "commit", hash: first }), [{ path: file, status: "A" }]);
  await write(file, "second\n");
  await act({ kind: "stage", paths: [file] });
  const old = (await state()).index;
  await write(file, "third\n");
  assert.deepEqual((await state()).files, [{ path: file, status: "MM" }]);
  assert.match(await diff(dir, file, true), /\+second/);
  const version = digest(await diff(dir, file, false));
  await write(file, "fourth\n");
  await assert.rejects(act({ kind: "restore", path: file, version }), /stale/);
  await act({ kind: "restore", path: file, version: digest(await diff(dir, file, false)) });
  assert.equal(await readFile(join(dir, file), "utf8"), "second\n");
  await act({ kind: "unstage", paths: [file] });
  await assert.rejects(act({ kind: "commit", message: "oops", index: old }), /stale/);
  assert.equal(await g("diff", "--cached", "--name-only"), "");
});
test("log graph keeps the first parent color regardless of which branch reaches the fork first", () => {
  for (const order of [["main", "side"], ["side", "main"]]) {
    const raw = [["merge", "main side"], ...order.map((id) => [id, "root"]), ["root", ""]]
      .map(([id, parents]) => [parents, id, "", "", "", id].join("\x1f"))
      .join("\n");
    const { rows } = logGraph(raw);
    const [merge, , , root] = rows;
    assert.equal(merge.merge, true);
    assert.equal(root.merge, false);
    assert.equal(root.color, merge.color);
    assert.equal(root.column, 0);
    assert.notEqual(rows.find((r) => r.id === "side")!.color, merge.color);
    assert.deepEqual(rows[2].edges.map((e) => e.to), [0, 0]);
    assert(logGraph(raw, "merge").rows[0].merge);
  }
});
test("divergent tips vs merge base, log graph, linked worktree, merge and delete", async (t) => {
  const { root, dir, file, g, write, act, state } = await setup(t);
  await g("add", ".");
  await g("commit", "--date=2025-03-04T00:07:09+09:00", "-m", "initial");
  const base = (await state()).head;
  await act({ kind: "new", name: "feature", from: base });
  await write(file, "feature\n");
  await g("commit", "-am", "feature");
  const right = (await state()).head;
  await act({ kind: "checkout", ref: "refs/heads/main" });
  await write("main-only", "base");
  await g("add", ".");
  await g("commit", "-m", "main");
  const left = (await state()).head;
  const range = { mode: "compare" as const, left, right, fork: true };
  assert.equal((await changes(dir, range)).length, 1);
  assert.equal((await changes(dir, { ...range, fork: false })).length, 2);
  assert.match(await diff(dir, file, false, range), /\+feature/);
  assert.equal((await state()).head, left);
  await act({ kind: "merge", ref: "refs/heads/feature" });
  const raw = await history(dir, 50);
  assert.match(raw, /feature/);
  const { rows, columns } = logGraph(raw);
  assert.equal(columns, 2);
  assert.equal(rows.length, 4);
  assert.deepEqual(rows[0].parents.split(" "), [left, right]);
  assert.deepEqual(rows[0].edges.map((e) => e.to), [0, 1]);
  assert.equal(rows.at(-1)?.id, base);
  assert.equal(rows.at(-1)?.date, "2025-03-04 00:07:09");
  assert.equal(rows.at(-1)?.edges.length, 0);
  for (let i = 0; i < rows.length - 1; i++) {
    const incoming = rows[i + 1].incoming;
    for (const edge of rows[i].edges) assert.equal(incoming[edge.to], edge.color);
    assert.equal(new Set(rows[i].edges.map((e) => e.to)).size, incoming.length);
  }
  const filtered = logGraph(raw, "initial").rows;
  assert.equal(filtered.length, 1);
  assert.deepEqual(filtered[0].incoming, []);
  await act({ kind: "delete", ref: "refs/heads/feature" });
  await g("worktree", "add", "--detach", join(root, "linked"), base);
  assert.equal((await discover(root)).length, 2);
  assert.equal((await references(dir)).branches.length, 1);
});
test("stash, apply, rename, tag, revert and cherry-pick", async (t) => {
  const { file, g, write, act, state, dir } = await setup(t);
  await g("add", ".");
  await g("commit", "-m", "initial");
  await write(file, "changed");
  await act({ kind: "stash", message: "hold" });
  const stash = (await references(dir)).stashes[0];
  await act({ kind: "apply", hash: stash.hash });
  await g("commit", "-am", "update");
  const hash = (await state()).head;
  await act({ kind: "rename", name: "next" });
  await act({ kind: "tag", name: "v1", hash });
  await act({ kind: "revert", hash });
  await act({ kind: "pick", hash });
  assert.equal(await readFile(join(dir, file), "utf8"), "changed");
});
test("remote operations only against temporary local bare repository", async (t) => {
  const { g, root, act, state, write, file } = await setup(t);
  const remote = join(root, "remote.git");
  await g("init", "--bare", remote);
  await g("add", ".");
  await g("commit", "-m", "initial");
  await g("remote", "add", "origin", remote);
  await g("push", "-u", "origin", "main");
  await write(file, "two");
  await g("commit", "-am", "two");
  await act({ kind: "push" });
  await act({ kind: "fetch" });
  await act({ kind: "pull" });
  assert.equal((await g("rev-parse", "origin/main")).trim(), (await state()).head);
});
test("rebase conflict, abort and compare unique history", async (t) => {
  const { file, g, write, act, state, dir } = await setup(t);
  await g("add", ".");
  await g("commit", "-m", "initial");
  await act({ kind: "new", name: "side", from: (await state()).head });
  await write(file, "side");
  await g("commit", "-am", "side-change");
  const side = (await state()).head;
  await act({ kind: "checkout", ref: "refs/heads/main" });
  await write(file, "main");
  await g("commit", "-am", "main-change");
  const main = (await state()).head;
  const out = await history(dir, 50, side, main);
  assert.match(out, /side-change/);
  assert.doesNotMatch(out, /main-change/);
  await assert.rejects(act({ kind: "rebase", ref: "refs/heads/side" }));
  assert.equal((await state()).operation, "rebase");
  await act({ kind: "abort", operation: "rebase" });
  assert.equal((await state()).head, main);
});

import { inspect, versions, create } from "../server/inspect";
import { refs as refsRpc, create as createRpc } from "../shared/api";
test("partial lines, inverse patch, version check and selective commit", async (t) => {
  const { dir, file, write, g, act, state } = await setup(t);
  await write(file, "one\ntwo\nthree\n");
  await g("add", ".");
  await g("commit", "-m", "base");
  await write(file, "one\nfirst\nsecond\ntwo\nthree\n");
  const patch = await diff(dir, file, false);
  const row = patch.split("\n").indexOf("+first");
  await act({ kind: "lines", mode: "stage", path: file, version: digest(patch), lines: [row] });
  assert.equal(await g("show", ":" + file), "one\nfirst\ntwo\nthree\n");
  await assert.rejects(
    act({ kind: "lines", mode: "stage", path: file, version: digest(patch), lines: [row] }),
  );
  const staged = await diff(dir, file, true);
  await act({
    kind: "lines",
    mode: "unstage",
    path: file,
    version: digest(staged),
    lines: [staged.split("\n").indexOf("+first")],
  });
  assert.equal(await g("diff", "--cached"), "");
  await act({ kind: "lines", mode: "rollback", path: file, version: digest(patch), lines: [row] });
  assert.equal(await readFile(join(dir, file), "utf8"), "one\nsecond\ntwo\nthree\n");
  const text = await inspect(dir, { kind: "export", path: file });
  await act({ kind: "applyPatch", text, reverse: true });
  await inspect(dir, { kind: "checkPatch", text, reverse: false });
  await act({ kind: "applyPatch", text, reverse: false });
  await g("add", ".");
  await write("only.txt", "new");
  await act({ kind: "commit", index: (await state()).index, message: "chosen", only: ["only.txt"] });
  assert.equal(await g("show", "HEAD:" + file), "one\ntwo\nthree\n");
  assert.equal(await g("show", "HEAD:only.txt"), "new");
  assert.match(await g("diff", "--cached"), /second/);
});

test("stash preview includes new files, pop, branch and worktree lifecycle", async (t) => {
  const { root, dir, g, write, act, state, file } = await setup(t);
  await g("add", ".");
  await g("commit", "-m", "base");
  const hash = (await state()).head;
  await act({ kind: "worktreeAdd", folder: "linked", name: "linked", hash });
  const refs = refsRpc.output.parse(await references(dir, root));
  assert(refs.trees.find((x) => x.name === "linked")?.removable);
  await act({ kind: "worktreeRemove", folder: "linked", hash });
  await act({ kind: "cleanup", refs: ["refs/heads/linked"] });
  await write("more", "extra\n");
  await write(file, "local\n");
  await act({ kind: "stash", message: "save" });
  const stash = (await references(dir)).stashes[0];
  const range = { mode: "stash" as const, hash: stash.hash };
  assert.equal((await changes(dir, range)).length, 2);
  assert.match(await diff(dir, "more", false, range), /extra/);
  await act({ kind: "pop", hash: stash.hash });
  assert.equal(await readFile(join(dir, "more"), "utf8"), "extra\n");
  assert.equal((await references(dir)).stashes.length, 0);
  await act({ kind: "ignore", path: "more", local: true });
  assert.match(await inspect(dir, { kind: "ignored" }), /more/);
  await act({ kind: "addIgnored", path: "more" });
  assert.match(await inspect(dir, { kind: "tree", hash }), /中文/);
});

test("conflict stages, stale editor and manual resolution", async (t) => {
  const { dir, g, file, write, act, state } = await setup(t);
  await g("add", ".");
  await g("commit", "-m", "base");
  await g("switch", "-c", "side");
  await write(file, "theirs\n");
  await g("commit", "-am", "theirs");
  await g("switch", "main");
  await write(file, "ours\n");
  await g("commit", "-am", "ours");
  await assert.rejects(act({ kind: "merge", ref: "refs/heads/side" }));
  const v = await versions(dir, file);
  assert.deepEqual([v.base, v.ours, v.theirs], ["base\n", "ours\n", "theirs\n"]);
  await write(file, "manual\n");
  await assert.rejects(act({ kind: "resolve", path: file, version: v.version, side: "theirs" }));
  await act({
    kind: "resolve",
    path: file,
    version: (await versions(dir, file)).version,
    side: "edited",
    text: "both\n",
  });
  await act({ kind: "continue", operation: "merge" });
  assert.equal((await state()).operation, undefined);
  assert.equal(await g("show", "HEAD:" + file), "both\n");
});

test("interactive rebase, reword, fixup, undo, log filters and amend", async (t) => {
  const { dir, g, file, write, act, state } = await setup(t);
  await g("add", ".");
  await g("commit", "-m", "base");
  await write(file, "a\n");
  await g("commit", "-am", "first");
  const start = (await state()).head;
  await write(file, "b\n");
  await g("commit", "-am", "second");
  const end = (await state()).head;
  await assert.rejects(act({ kind: "rewrite", start, steps: [{ action: "drop", hash: start }] }));
  await act({
    kind: "rewrite",
    start,
    steps: [
      { action: "reword", hash: start },
      { action: "fixup", hash: end },
    ],
    message: "combined",
  });
  assert.equal(await g("log", "-1", "--format=%s"), "combined\n");
  assert.equal(await g("show", "HEAD:" + file), "b\n");
  assert.match(
    await history(dir, 10, undefined, undefined, {
      text: "combined",
      author: "Test",
      path: file,
      follow: true,
    }),
    /combined/,
  );
  await act({ kind: "commit", index: "", message: "changed", amend: true });
  await act({ kind: "undo" });
  assert.equal((await state()).files[0].status, "M ");
});

test("initialize, configure and publish to a local bare remote, tag, clone, remove", async (t) => {
  const { dir, root, g, act, state } = await setup(t);
  const remote = join(root, "local.git");
  await g("init", "--bare", "-b", "main", remote);
  await g("add", ".");
  await g("commit", "-m", "root");
  await act({ kind: "remoteAdd", remote: "local", url: remote });
  await act({ kind: "remoteRename", remote: "local", name: "origin" });
  await act({ kind: "push", target: { remote: "origin", branch: "main" }, track: true });
  const hash = (await state()).head;
  await act({ kind: "tag", name: "v2", message: "release", hash });
  assert.equal((await references(dir)).branches.find((x) => x.name === "v2")?.hash, hash);
  await act({ kind: "tagPush", remote: "origin", ref: "refs/tags/v2" });
  await create(root, { folder: "copy", url: remote });
  assert.equal((await status(join(root, "copy"), "copy")).head, hash);
  await act({ kind: "tagDelete", ref: "refs/tags/v2", remote: "origin" });
  await act({ kind: "remoteRemove", remote: "origin" });
  await create(root, { folder: "empty" });
  assert.equal((await status(join(root, "empty"), "empty")).head, "(initial)");
  assert(!createRpc.input.safeParse({ workspaceId: "w", url: remote, folder: "../outside" }).success);
});

test("stash only the literal selected path, then split and drop one file from tip", async (t) => {
  const { dir, g, file, act, state, write } = await setup(t);
  await g("add", ".");
  await g("commit", "-m", "base");
  await write("[a].txt", "exact\n");
  await write("a.txt", "other\n");
  await act({ kind: "stash", paths: ["[a].txt"], message: "one" });
  assert.deepEqual(
    (await state()).files.map((x) => x.path),
    ["a.txt"],
  );
  const hash = (await references(dir)).stashes[0].hash;
  await act({ kind: "pop", hash });
  await write(file, "edited");
  await g("add", ".");
  await g("commit", "-m", "three");
  await act({ kind: "split", path: "a.txt" });
  assert.deepEqual((await state()).files, []);
  await act({ kind: "split", path: "[a].txt", message: "separate" });
  assert.equal(await g("log", "-1", "--format=%s"), "separate\n");
  assert.equal(await g("diff", "--name-only", "HEAD^", "HEAD"), "[a].txt\n");
  assert.deepEqual((await state()).files, []);
  const previous = await inspect(dir, { kind: "exclude" });
  await act({ kind: "saveExclude", previous, text: "temp\n" });
  await assert.rejects(act({ kind: "saveExclude", previous, text: "x" }), /stale/);
});

test("block arrows stage, unstage, overwrite and undo only the clicked edit", async (t) => {
  const { dir, g, file, write, act, state } = await setup(t);
  const before = "one\nkeep\ntwo\n";
  const after = "first\nextra\nkeep\nsecond";
  const partial = "first\nextra\nkeep\ntwo\n";
  await write(file, before);
  await g("add", file);
  await g("commit", "-m", "before");
  const base = (await state()).head;
  await write(file, after);
  const read = () => readFile(join(dir, file), "utf8");
  const index = () => g("show", ":" + file);
  async function block(mode: "stage" | "unstage" | "rollback", rows: string[], hash?: string) {
    const text = await diff(dir, file, mode === "unstage", hash ? { mode: "local", hash } : undefined);
    const lines = rows.map((row) => text.split("\n").indexOf(row));
    return act({ kind: "lines", mode, path: file, base: hash, block: true, lines, version: digest(text) });
  }
  const undo = (token: string) => act({ kind: "undoBlock", token });
  const first = ["-one", "+first", "+extra"];
  const staged = await block("stage", first);
  assert.equal(await index(), partial);
  assert.equal(await read(), after);
  await undo(staged);
  assert.equal(await index(), before);
  await assert.rejects(undo(staged), /undoExpired/);
  await block("stage", first);
  const unstaged = await block("unstage", first);
  assert.equal(await index(), before);
  await undo(unstaged);
  assert.equal(await index(), partial);
  const restored = await block("rollback", ["-two", "+second"]);
  assert.equal(await read(), partial);
  assert.equal(await diff(dir, file, false), "");
  await undo(restored);
  assert.equal(await read(), after);
  const overwritten = await block("rollback", first, base);
  assert.equal(await read(), "one\nkeep\nsecond");
  assert.equal(await index(), partial);
  await write(file, "later\n");
  await assert.rejects(undo(overwritten), /diffChangedRefresh/);
  assert.equal(await read(), "later\n");
});

test("comparison undo keeps the full stack and preflights all files before undoing", async (t) => {
  const { dir, file, write, g, act } = await setup(t);
  const other = "other.txt";
  await write(other, "original\n");
  await g("add", file, other);
  await g("commit", "-m", "start");
  await write(file, "already staged\n");
  await g("add", file);
  await write(file, "working\n");
  await write(other, "local\n");
  const read = (path: string) => readFile(join(dir, path), "utf8");
  async function edit(path: string, mode: "rollback" | "stage" | "unstage", previous?: string) {
    const patch = await diff(dir, path, mode === "unstage");
    const lines = patch.split("\n").flatMap((line, i) => /^[+-]/.test(line) && !/^(---|\+\+\+)/.test(line) ? [i] : []);
    return act({ kind: "lines", path, mode, version: digest(patch), lines, block: true, previous });
  }
  const first = await edit(other, "rollback");
  let top = await edit(file, "stage", first);
  await assert.rejects(act({ kind: "undoBlock", token: first }), /undoExpired/);
  for (let i = 0; i < 5; i++) {
    top = await edit(file, "unstage", top);
    top = await edit(file, "stage", top);
  }
  const next = await edit(file, "unstage", top);
  const last = await edit(file, "rollback", next);
  assert.equal(await read(file), "base\n");
  await act({ kind: "undoBlock", token: last });
  assert.equal(await read(file), "working\n");
  await act({ kind: "undoBlock", token: next });
  assert.equal(await g("show", ":" + file), "working\n");
  await write(other, "external\n");
  await assert.rejects(act({ kind: "undoBlock", token: top, all: true }), /diffChangedRefresh/);
  assert.equal(await read(other), "external\n");
  assert.equal(await g("show", ":" + file), "working\n");
  await write(other, "original\n");
  await act({ kind: "undoBlock", token: top, all: true });
  assert.equal(await read(other), "local\n");
  assert.equal(await read(file), "working\n");
  assert.equal(await g("show", ":" + file), "already staged\n");
  await assert.rejects(act({ kind: "undoBlock", token: top }), /undoExpired/);
});

test("fold unchanged lines around insertions and deletions without shifting patch IDs", async (t) => {
  const { dir, g, file, write } = await setup(t);
  const lines = Array.from({ length: 80 }, (_, i) => "line " + (i + 1));
  const original = lines.join("\n") + "\n";
  await write(file, original);
  await g("add", ".");
  lines.splice(65, 1);
  lines.splice(32, 0, "inserted");
  await write(file, lines.join("\n") + "\n");
  const patchText = await diff(dir, file, false);
  const base = await diffBase(dir, patchText);
  assert.equal(base, original);
  for (const split of [true, false]) {
    const rows = splitPatch(patchText, split);
    const closed = withContext(rows, 0, base, {}, split);
    assert.deepEqual(closed.flatMap(r => r.gap ?? []), [
      { a: 1, b: 1, count: 28 },
      { a: 37, b: 38, count: 25 },
      { a: 71, b: 71, count: 10 },
    ]);
    const partial = withContext(rows, 0, base, { 1: 1, 37: 1, 71: 1 }, split);
    assert.deepEqual(partial.flatMap(r => r.gap ? [r.gap.count] : []), [24, 17, 6]);
    assert.deepEqual(partial.flatMap(r => r.left && r.left.id < 0 ? [r.left.a] : []),
      [25, 26, 27, 28, 37, 38, 39, 40, 58, 59, 60, 61, 71, 72, 73, 74]);
    const open = withContext(rows, 0, base, { 37: 3 }, split);
    assert.equal(open.length, closed.length + 25);
    const first = open.find(r => r.left?.b === 38);
    assert.equal(first?.left?.text, "line 37");
    assert.equal(first?.right?.b, split ? 38 : undefined);
    assert.equal(open.find(r => r.left?.b === 62)?.left?.text, "line 61");
    const last = open.filter(r => r.header).at(-1)!;
    assert.equal(rows[last.offset!].header, last.header);
    assert.deepEqual(open.flatMap(r => r.block ?? []), closed.flatMap(r => r.block ?? []));
  }
});
