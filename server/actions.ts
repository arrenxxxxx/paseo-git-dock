import type { RpcInput } from "@getpaseo/plugin";
import type { run } from "../shared/api";
import { branches, diff, digest, git, references, status } from "./git";

const busy = new Set<string>();
export async function apply(dir: string, input: RpcInput<typeof run>) {
  if (busy.has(dir)) throw Error("Another Git operation is running");
  busy.add(dir);
  try {
    const s = await status(dir, input.repo);
    if (s.head !== input.head || s.current !== input.current)
      throw Error("HEAD changed. Refresh and try again.");
    const { op } = input;
    if ("paths" in op && op.paths.some((p) => !s.files.some((f) => f.path === p)))
      throw Error("File list changed. Refresh first.");
    if ("ref" in op && !(await branches(dir)).some((b) => b.ref === op.ref)) throw Error("Unknown ref");
    const local = (ref: string) => {
      if (!ref.startsWith("refs/heads/")) throw Error("Select a local branch");
      return ref.slice(11);
    };
    switch (op.kind) {
      case "stage":
        return await git(dir, "add", "-A", "--", ...op.paths);
      case "unstage":
        return await git(
          dir,
          ...(s.head === "(initial)" ? ["rm", "--cached"] : ["restore", "--staged"]),
          "--",
          ...op.paths,
        );
      case "restore": {
        if (
          !s.files.some((f) => f.path === op.path && /^[ MAD][MD]$/.test(f.status)) ||
          digest(await diff(dir, op.path, false)) !== op.version
        )
          throw Error("File changed or cannot be restored");
        return await git(dir, "restore", "--worktree", "--", op.path);
      }
      case "commit":
        if (s.index !== op.index) throw Error("Staging area changed. Review it again.");
        return await git(dir, "commit", "-m", op.message);
      case "new":
        return await git(dir, "switch", "-c", op.name, op.from);
      case "checkout":
        if (op.ref.startsWith("refs/remotes/")) return await git(dir, "switch", "--track", op.ref.slice(13));
        if (op.ref.startsWith("refs/tags/")) return await git(dir, "switch", "--detach", op.ref);
        return await git(dir, "switch", "--no-guess", local(op.ref));
      case "rename":
        return await git(dir, "branch", "-m", op.name);
      case "delete":
        return await git(dir, "branch", "-d", "--", local(op.ref));
      case "continue":
      case "abort":
        if (!s.operation || s.operation !== op.operation) throw Error("Operation changed");
        return await git(dir, s.operation, "--" + op.kind);
      case "rebase":
        if (s.files.length) throw Error("Commit or stash your changes first");
        return await git(dir, "rebase", op.ref);
      case "merge":
        return await git(dir, "merge", "--no-edit", op.ref);
      case "pick":
        return await git(dir, "cherry-pick", op.hash);
      case "revert":
        return await git(dir, "revert", "--no-edit", op.hash);
      case "tag":
        return await git(dir, "tag", op.name, op.hash);
      case "stash":
        return await git(dir, "stash", "push", "-u", ...(op.message ? ["-m", op.message] : []));
      case "apply":
        if (!(await references(dir)).stashes.some((x) => x.hash === op.hash))
          throw Error("Stash disappeared");
        return await git(dir, "stash", "apply", op.hash);
      case "fetch":
        return await git(dir, "fetch", "--all");
      case "pull":
        return await git(dir, "pull", "--ff-only");
      case "push": {
        if (!s.tracking || s.current === "(detached)") throw Error("Set an upstream first");
        const remote = (await git(dir, "config", "--get", "branch." + s.current + ".remote")).trim();
        const dest = (await git(dir, "config", "--get", "branch." + s.current + ".merge")).trim();
        if (!dest.startsWith("refs/heads/") || !remote || remote.startsWith("-"))
          throw Error("Invalid upstream");
        return await git(dir, "push", "--no-follow-tags", remote, "HEAD:" + dest);
      }
    }
  } finally {
    busy.delete(dir);
  }
}
