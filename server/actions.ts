import type { RpcInput } from "@getpaseo/plugin";
import { canRestore, type run, type Operation } from "../shared/api";
import { changes, branches, diff, digest, git, references, status, worktrees } from "./git";
import { applyPatch, vacant, excludePath, restoreVersion } from "./inspect";
import { ignore, lines, resolveConflict, rewrite, undoBlock } from "./edit";
import { dirname, join } from "node:path";
import { realpath, readFile, writeFile, lstat } from "node:fs/promises";

const busy = new Set<string>();
export async function apply(dir: string, input: RpcInput<typeof run>, root = dirname(dir)) {
  const key = (await git(dir, "rev-parse", "--path-format=absolute", "--git-common-dir")).trimEnd();
  if (busy.has(key)) throw Error("[git-dock:busy]");
  busy.add(key);
  try {
    return await perform(dir, input, await realpath(root));
  } finally {
    busy.delete(key);
  }
}

async function push(dir: string, current: string, op: Extract<Operation, { kind: "push" }>) {
  const remote =
    op.target?.remote ?? (await git(dir, "config", "--get", "branch." + current + ".remote")).trim();
  const dest = op.target
    ? "refs/heads/" + op.target.branch
    : (await git(dir, "config", "--get", "branch." + current + ".merge")).trim();
  if (
    !dest.startsWith("refs/heads/") ||
    !remote ||
    remote.startsWith("-") ||
    (current === "(detached)" && !op.hash)
  )
    throw Error("[git-dock:selectPushTarget]");
  await git(dir, "check-ref-format", dest);
  return git(
    dir,
    "push",
    ...(op.force ? ["--force-with-lease"] : []),
    ...(op.track && !op.hash ? ["-u"] : []),
    op.tags ? "--tags" : "--no-follow-tags",
    "--",
    remote,
    (op.hash ?? "HEAD") + ":" + dest,
  );
}

async function perform(dir: string, input: RpcInput<typeof run>, root: string): Promise<string> {
  const s = await status(dir, input.repo);
  if (s.head !== input.head || s.current !== input.current) throw Error("[git-dock:stale]");
  const { op } = input;
  const paths = "paths" in op ? op.paths : op.kind === "commit" ? op.only : undefined;
  if (paths && op.kind !== "restorePaths" && paths.some((p) => !s.files.some((f) => f.path === p)))
    throw Error("[git-dock:stale]");
  const local = (ref: string) => {
    if (!ref.startsWith("refs/heads/") || ref.slice(11).startsWith("-")) throw Error("Select a local branch");
    return ref.slice(11);
  };
  if ("ref" in op && op.ref && !(await branches(dir)).some((b) => b.ref === op.ref))
    throw Error("[git-dock:stale]");
  const clean = () => {
    if (s.operation || s.files.length) throw Error("[git-dock:finishTheOperationAndCommit]");
  };
  const checkIndex = (index: string) => {
    if (s.index !== index) throw Error("[git-dock:stale]");
  };
  const g = (...args: string[]) => git(dir, ...args);
  switch (op.kind) {
    case "saveExclude": {
      const path = await excludePath(dir);
      const stat = await lstat(path).catch(() => null);
      if (stat && (!stat.isFile() || stat.nlink !== 1 || (await realpath(path)) !== path))
        throw Error("[git-dock:ignoreFileMustBeRegular]");
      if ((stat ? await readFile(path, "utf8") : "") !== op.previous) throw Error("[git-dock:stale]");
      await writeFile(path, op.text);
      return "[git-dock:updated]";
    }
    case "split": {
      clean();
      const files = await changes(dir, { mode: "commit", hash: s.head });
      const parents = (await g("show", "-s", "--format=%P", "HEAD")).trim();
      if (!parents || parents.includes(" ") || files.length < 2 || !files.some((f) => f.path === op.path))
        throw Error("[git-dock:singleFile]");
      await g(
        "restore",
        "--source=" + parents,
        "--staged",
        ...(op.message ? [] : ["--worktree"]),
        "--",
        op.path,
      );
      const amended = await g("commit", "--amend", "--no-edit");
      if (!op.message) return amended;
      await g("add", "-A", "--", op.path);
      return amended + (await g("commit", "-m", op.message));
    }
    case "syncRewrite": {
      clean();
      if (
        !op.ref.startsWith("refs/remotes/") ||
        (await g("rev-parse", "--symbolic-full-name", "@{upstream}")).trim() !== op.ref ||
        (await g("rev-parse", op.ref)).trim() !== op.hash
      )
        throw Error("[git-dock:stale]");
      const base = (await g("merge-base", "--fork-point", op.ref, "HEAD")).trim();
      return g("rebase", "--onto", op.hash, base);
    }
    case "stage":
      return g("add", "-A", "--", ...op.paths);
    case "intent":
      return g("add", "-N", "--", ...op.paths);
    case "unstage":
      return g(...(s.head === "(initial)" ? ["rm", "--cached"] : ["restore", "--staged"]), "--", ...op.paths);
    case "untrack":
      return g("rm", "--cached", "--", op.path);
    case "ignore":
      return ignore(dir, op.path, op.local);
    case "addIgnored":
      if (
        (await g("ls-files", "--others", "--ignored", "--exclude-standard", "-z", "--", op.path)) !==
        op.path + "\0"
      )
        throw Error("[git-dock:fileChanged]");
      return g("add", "-f", "--", op.path);
    case "restore":
      if (
        !s.files.some((f) => f.path === op.path && canRestore(f)) ||
        digest(await diff(dir, op.path, false)) !== op.version
      )
        throw Error("[git-dock:stale]");
      return g("restore", "--worktree", "--", op.path);
    case "restorePaths":
      if ((await restoreVersion(dir, op.paths, s)) !== op.version) throw Error("[git-dock:stale]");
      return g("restore", "--worktree", "--", ...op.paths);
    case "lines":
      return lines(dir, op, s);
    case "undoBlock":
      return undoBlock(dir, op.token, s, op.all);
    case "resolve":
      return resolveConflict(dir, op);
    case "unresolve":
      return g("checkout", "-m", "--", op.path);
    case "getFile":
      if (
        s.files.some((f) => f.path === op.path) ||
        (await g("ls-files", "--others", "--ignored", "--exclude-standard", "-z", "--", op.path))
      )
        throw Error("[git-dock:stashLocalChangesFirst]");
      if (!(await g("ls-tree", "-z", op.hash, "--", op.path)).startsWith("100"))
        throw Error("[git-dock:selectARegularFile]");
      return g("restore", "--source=" + op.hash, "--worktree", "--", op.path);
    case "applyPatch":
      return applyPatch(dir, op.text, op.reverse);
    case "commit": {
      checkIndex(op.index);
      if (s.operation) throw Error("[git-dock:useContinue]");
      if (!op.amend && !op.only && !s.index) throw Error("[git-dock:nothingStaged]");
      if (op.only) {
        const untracked = op.only.filter((p) => s.files.some((f) => f.path === p && f.status === "??"));
        if (untracked.length) await g("add", "-N", "--", ...untracked);
      }
      const result = await g(
        "commit",
        ...(op.amend ? ["--amend"] : []),
        ...(op.signoff ? ["--signoff"] : []),
        ...(op.sign ? ["-S"] : []),
        ...(op.skipHooks ? ["--no-verify"] : []),
        ...(op.author ? ["--author=" + op.author] : []),
        "-m",
        op.message,
        ...(op.only ? ["--only", "--", ...op.only] : []),
      );
      if (!op.push) return result;
      try {
        return result + "\n" + (await push(dir, s.current, { kind: "push" }));
      } catch (e) {
        throw Error("[git-dock:committedPushFailed]" + String(e));
      }
    }
    case "fixup":
      checkIndex(op.index);
      return g("commit", (op.squash ? "--squash=" : "--fixup=") + op.hash, "--no-edit");
    case "new":
      return op.stay ? g("branch", op.name, op.from) : g("switch", "-c", op.name, op.from);
    case "checkout":
      if (op.ref.startsWith("refs/remotes/"))
        return g("switch", ...(op.local ? ["-c", op.local] : []), "--track", op.ref);
      if (op.ref.startsWith("refs/tags/")) return g("switch", "--detach", op.ref);
      if (op.rebase) clean();
      {
        const result = await g("switch", "--no-guess", local(op.ref));
        if (op.update) return result + (await g("pull", "--ff-only"));
        return op.rebase ? result + (await g("rebase", s.head)) : result;
      }
    case "detach":
      return g("switch", "--detach", op.hash);
    case "rename":
      return g("branch", "-m", ...(op.ref ? [local(op.ref)] : []), op.name);
    case "delete":
      return g("branch", op.force ? "-D" : "-d", "--", local(op.ref));
    case "cleanup": {
      const merged = (await g("branch", "--format=%(refname)", "--merged", "HEAD")).split("\n");
      if (op.refs.some((ref) => !merged.includes(ref) || local(ref) === s.current))
        throw Error("[git-dock:branchChanged]");
      return g("branch", "-d", "--", ...op.refs.map(local));
    }
    case "upstream":
      return g("branch", op.ref ? "--set-upstream-to=" + op.ref : "--unset-upstream");
    case "continue":
    case "skip":
    case "abort":
      if (!s.operation || s.operation !== op.operation || (op.kind === "skip" && s.operation === "merge"))
        throw Error("[git-dock:stale]");
      return g(s.operation, "--" + op.kind);
    case "rebase":
      if (!op.autoStash) clean();
      return g("rebase", ...(op.autoStash ? ["--autostash"] : []), op.ref);
    case "merge":
      return g(
        "merge",
        "--no-edit",
        ...(op.mode === "no-commit" ? ["--no-ff", "--no-commit"] : op.mode ? ["--" + op.mode] : []),
        op.ref,
      );
    case "pick":
    case "revert":
      return g(
        op.kind === "pick" ? "cherry-pick" : "revert",
        "--no-edit",
        ...(op.noCommit ? ["-n"] : []),
        ...(op.mainline ? ["-m", String(op.mainline)] : []),
        op.hash,
      );
    case "reset":
      return g("reset", "--" + op.mode, op.hash);
    case "undo":
      return g("reset", "--soft", "HEAD^");
    case "rewrite":
      clean();
      return rewrite(dir, op);
    case "tag":
      return g(
        "tag",
        ...(op.force ? ["-f"] : []),
        ...(op.message ? ["-a", "-m", op.message] : []),
        op.name,
        op.hash,
      );
    case "tagDelete":
    case "tagPush":
      if (!op.ref.startsWith("refs/tags/")) throw Error("[git-dock:selectATag]");
      if (op.remote) return g("push", "--", op.remote, (op.kind === "tagDelete" ? ":" : "") + op.ref);
      return g("tag", "-d", "--", op.ref.slice(10));
    case "stash": {
      const msg = op.shelf ? "[Shelf] " + op.message : op.message;
      return g(
        "stash",
        "push",
        ...(op.tracked ? [] : ["-u"]),
        ...(op.keep ? ["--keep-index"] : []),
        ...(msg ? ["-m", msg] : []),
        ...(op.paths ? ["--", ...op.paths.map((path) => ":(literal)" + path)] : []),
      );
    }
    case "apply":
    case "pop":
    case "drop":
    case "unstashAs":
    case "clear": {
      const list = (await references(dir)).stashes.map((x) => x.hash);
      if (op.kind === "clear") {
        if (JSON.stringify(list) !== JSON.stringify(op.hashes)) throw Error("[git-dock:stashListChanged]");
        return g("stash", "clear");
      }
      const i = list.indexOf(op.hash);
      if (i < 0) throw Error("[git-dock:stale]");
      const ref = "stash@{" + i + "}";
      if (op.kind === "unstashAs") return g("stash", "branch", op.name, ref);
      if (op.kind === "drop") return g("stash", "drop", ref);
      return g("stash", op.kind, ...(op.index ? ["--index"] : []), ref);
    }
    case "remoteAdd":
      return g("remote", "add", op.remote, op.url);
    case "remoteEdit":
      return g("remote", "set-url", op.remote, op.url);
    case "remoteRename":
      return g("remote", "rename", op.remote, op.name);
    case "remoteRemove":
      return g("remote", "remove", op.remote);
    case "remoteDelete": {
      const ref = "refs/heads/" + op.branch;
      await g("check-ref-format", ref);
      return g("push", "--force-with-lease=" + ref + ":" + op.hash, "--", op.remote, ":" + ref);
    }
    case "fetch":
      return g(
        "fetch",
        ...(op.prune ? ["--prune"] : []),
        ...(op.unshallow ? ["--unshallow"] : []),
        op.remote ?? "--all",
      );
    case "pull":
      return g(
        "pull",
        op.method === "merge" ? "--no-rebase" : op.method === "rebase" ? "--rebase" : "--ff-only",
        ...(op.autoStash ? ["--autostash"] : []),
        ...(op.target ? [op.target.remote, op.target.branch] : []),
      );
    case "push":
      return push(dir, s.current, op);
    case "worktreeAdd":
      return g(
        "worktree",
        "add",
        ...(op.name ? ["-b", op.name] : ["--detach"]),
        await vacant(root, op.folder),
        op.hash,
      );
    case "worktreeRemove": {
      const tree = (await worktrees(dir, root)).find(
        (t) => t.removable && t.path === join(root, op.folder) && t.hash === op.hash,
      );
      if (!tree || (await realpath(tree.path)) !== tree.path) throw Error("[git-dock:cannotRemoveWorktree]");
      return g("worktree", "remove", "--", tree.path);
    }
  }
}
