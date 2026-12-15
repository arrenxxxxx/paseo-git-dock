import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, readFile, rm, symlink, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { apply } from "../server/actions";
import {
  git,
  changes,
  discover,
  resolveRepo,
  history,
  references,
  status,
  diff,
  digest,
} from "../server/git";
import { run, patch, type Operation } from "../shared/api";

async function setup(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), "desk-"));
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
  await assert.rejects(act({ kind: "restore", path: file, version }), /changed/);
  await act({ kind: "restore", path: file, version: digest(await diff(dir, file, false)) });
  assert.equal(await readFile(join(dir, file), "utf8"), "second\n");
  await act({ kind: "unstage", paths: [file] });
  await assert.rejects(act({ kind: "commit", message: "oops", index: old }), /changed/);
  assert.equal(await g("diff", "--cached", "--name-only"), "");
});
test("divergent tips vs merge base, log graph, linked worktree, merge and delete", async (t) => {
  const { root, dir, file, g, write, act, state } = await setup(t);
  await g("add", ".");
  await g("commit", "-m", "initial");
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
  assert.match(await history(dir, 50), /feature/);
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
