import { defaultDepth } from "../shared/discovery";
import { logArgs } from "../shared/log";
import { execCommand } from "@getpaseo/plugin/server";
import { createHash } from "node:crypto";
import { lstat, readdir, realpath } from "node:fs/promises";
import { basename, join, dirname, relative, sep } from "node:path";
import { diffContext, type Branch, type Entry, type Range, type Repo } from "../shared/api";

export const git = (cwd: string, ...args: string[]) => gitEnv(cwd, {}, ...args);
export const redact = (s: string) => s.replace(/(https?:\/\/)[^/\s]+@/g, "$1***@");
export async function gitEnv(cwd: string, env: NodeJS.ProcessEnv, ...args: string[]) {
  try {
    const { stdout, stderr } = await execCommand(
      "git",
      [
        "--no-optional-locks",
        // stash push internally passes its own pathspec magic to clean.
        ...(args[0] === "stash" && args[1] === "push" ? [] : ["--literal-pathspecs"]),
        "-c",
        "core.quotePath=false",
        "-c",
        "color.ui=false",
        ...args,
      ],
      {
        cwd,
        shell: false,
        timeout: 120000,
        maxBuffer: 8 * 1024 * 1024,
        env: {
          ...process.env,
          GIT_TERMINAL_PROMPT: "0",
          GIT_EDITOR: "true",
          GIT_MERGE_AUTOEDIT: "no",
          LC_ALL: "C",
          ...env,
        },
      },
    );
    return ["fetch", "pull", "push", "switch", "clone"].includes(args[0]) ? redact(stdout + stderr) : stdout;
  } catch (e) {
    const err = e as {
      code?: number;
      stdout?: string;
      stderr?: string;
      message: string;
    };
    if (args.includes("--no-index") && err.code === 1 && err.stdout) return err.stdout;
    throw new Error(
      (err.stderr || err.message)
        .replace(/(https?:\/\/)[^/\s]+@/g, "$1***@")
        .trim()
        .slice(0, 1600),
    );
  }
}
export const digest = (s: string) => createHash("sha256").update(s).digest("hex");
async function marker(dir: string) {
  const path = join(dir, ".git");
  const entry = await lstat(path).catch((e) => {
    if (e.code !== "ENOENT") throw e;
    return undefined;
  });
  // Empty .git placeholders must not hide nested repositories.
  if (entry?.isDirectory() && (await readdir(path)).length === 0) return undefined;
  return entry;
}
const validPart = (part: string) =>
  !!part && part !== "." && part !== ".." && part.toLowerCase() !== ".git" && !/[\\/:\0]/.test(part);

// Recheck every component for RPCs, including old tabs after the scan settings change.
export async function resolveRepo(root: string, id: string, depth = defaultDepth) {
  const parts = id === "." ? [] : id.split("/");
  if (parts.length > depth || !parts.every(validPart)) throw Error("Invalid repository");
  let dir = await realpath(root);
  for (const part of parts) {
    if (await marker(dir)) throw Error("Invalid repository");
    dir = join(dir, part);
    if (!(await lstat(dir)).isDirectory()) throw Error("Invalid repository");
  }
  const gitEntry = await marker(dir);
  if (
    !(gitEntry?.isDirectory() || gitEntry?.isFile()) ||
    (await git(dir, "rev-parse", "--show-prefix")) !== "\n"
  )
    throw Error("Repository no longer available");
  return dir;
}
const records = (s: string) => s.split("\0").filter(Boolean);
export async function status(dir: string, repo: string): Promise<Repo> {
  const raw = records(await git(dir, "status", "--porcelain=v2", "--branch", "--no-renames", "-z", "-uall"));
  const header = (key: string) =>
    raw.find((s) => s.startsWith("# branch." + key + " "))?.slice(key.length + 10) ?? "";
  const files = raw
    .filter((l) => !l.startsWith("#"))
    .map((l) => {
      if (l.startsWith("? ")) return { status: "??", path: l.slice(2) };
      return {
        status: l.slice(2, 4).replaceAll(".", " "),
        path: l
          .split(" ")
          .slice(l[0] === "u" ? 10 : 8)
          .join(" "),
      };
    });
  const gitDir = (await git(dir, "rev-parse", "--absolute-git-dir")).trimEnd();
  const markers = {
    "rebase-merge": "rebase",
    "rebase-apply": "rebase",
    MERGE_HEAD: "merge",
    CHERRY_PICK_HEAD: "cherry-pick",
    REVERT_HEAD: "revert",
  } as const;
  const operation = (
    await Promise.all(
      Object.entries(markers).map(
        async ([file, kind]) =>
          await lstat(join(gitDir, file)).then(
            () => kind,
            () => undefined,
          ),
      ),
    )
  ).find(Boolean);
  const index = files.some((f) => f.status[0] !== " " && f.status[0] !== "?")
    ? digest(await git(dir, "ls-files", "--stage", "-z"))
    : "";
  return {
    repo,
    operation,
    name: repo === "." ? basename(dir) : repo,
    current: header("head"),
    head: header("oid"),
    tracking: [header("upstream"), header("ab")].filter(Boolean).join(" "),
    files,
    index,
    error: "",
  };
}
export async function discover(root: string, depth = defaultDepth) {
  const results: Repo[] = [];
  let level = ["."];
  for (let i = 0; level.length; i++) {
    const pending = level.values();
    const next: string[] = [];
    async function worker() {
      for (const repo of pending) {
        const dir = join(root, repo);
        try {
          if (!(await marker(dir))) {
            if (i < depth) {
              for (const child of await readdir(dir, { withFileTypes: true })) {
                if (child.isDirectory() && validPart(child.name))
                  next.push(repo === "." ? child.name : repo + "/" + child.name);
              }
            }
            continue;
          }
        } catch (e) {
          if (repo === ".") throw e;
          continue;
        }
        try {
          results.push(await status(await resolveRepo(root, repo, depth), repo));
        } catch (e) {
          results.push({
            repo,
            name: repo === "." ? basename(dir) : repo,
            current: "",
            head: "",
            tracking: "",
            error: String(e),
            files: [],
            index: "",
          });
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(4, level.length) }, worker));
    level = next;
  }
  return results.sort((a, b) => b.files.length - a.files.length || a.name.localeCompare(b.name));
}
export async function branches(dir: string): Promise<Branch[]> {
  const raw = await git(
    dir,
    "for-each-ref",
    "--sort=-committerdate",
    "--format=%(refname)%09%(objectname)%09%(*objectname)%09%(upstream:short)%09%(symref)",
    "refs/heads",
    "refs/remotes",
    "refs/tags",
  );
  return raw
    .split("\n")
    .filter(Boolean)
    .flatMap((line) => {
      const [ref, object, peeled, upstream, sym] = line.split("\t");
      return sym
        ? []
        : [
            {
              ref,
              name: ref.replace(/^refs\/(heads|remotes|tags)\//, ""),
              hash: peeled || object,
              upstream,
            },
          ];
    });
}
export async function worktrees(dir: string, root: string) {
  const raw = await git(dir, "worktree", "list", "--porcelain", "-z");
  return raw
    .split("\0\0")
    .filter(Boolean)
    .map((row, i) => {
      const parts = row.split("\0");
      const get = (key: string) => parts.find((l) => l.startsWith(key + " "))?.slice(key.length + 1) ?? "";
      const path = get("worktree");
      const id = relative(root, path).split(sep).join("/");
      return {
        path,
        name: basename(path),
        repo: !id ? "." : id.split("/").every(validPart) ? id : undefined,
        branch: get("branch").replace(/^refs\/heads\//, ""),
        hash: get("HEAD"),
        removable:
          i > 0 && dirname(path) === root && path !== dir && !parts.some((l) => l.startsWith("locked")),
      };
    });
}
export async function references(dir: string, root = dirname(dir)) {
  const [list, raw, remoteList, trees, shallow, merged] = await Promise.all([
    branches(dir),
    git(dir, "stash", "list", "--format=%H%x09%gs"),
    git(dir, "remote", "-v"),
    worktrees(dir, root),
    git(dir, "rev-parse", "--is-shallow-repository"),
    git(dir, "branch", "--format=%(refname)", "--merged", "HEAD").catch(() => ""),
  ]);
  const mergedRefs = new Set(merged.split("\n"));
  const remotes = remoteList.split("\n").flatMap((l) => {
    const m = /^(.*?)\t(.*) \(fetch\)$/.exec(l);
    return m ? [{ name: m[1], url: redact(m[2]) }] : [];
  });
  return {
    branches: list.map((b) => ({ ...b, merged: mergedRefs.has(b.ref) })),
    remotes,
    trees,
    shallow: shallow.trim() === "true",
    stashes: raw
      .trim()
      .split("\n")
      .filter(Boolean)
      .map((line) => ({
        hash: line.split("\t")[0],
        title: line.slice(line.indexOf("\t") + 1),
      })),
  };
}
export async function history(dir: string, ...params: Parameters<typeof logArgs>) {
  return git(dir, ...logArgs(...params));
}
export function diffArgs(range: Range) {
  if (range.mode === "local") return ["diff", range.hash];
  if (range.mode === "stash") return ["stash", "show", "--include-untracked", range.hash];
  return range.mode === "commit"
    ? ["show", "--format=", "--root", "--diff-merges=first-parent", range.hash]
    : ["diff", range.left + (range.fork ? "..." : "..") + range.right];
}
export const plain = ["--no-ext-diff", "--no-textconv", "--no-renames", "--no-color"];
export async function changes(dir: string, range: Range) {
  const data = records(
    await git(
      dir,
      ...diffArgs(range),
      ...plain,
      "--name-status",
      "-z",
      ...(range.mode === "stash" ? [] : ["--"]),
    ),
  );
  const out: Entry[] = [];
  for (let i = 0; i < data.length; i += 2) out.push({ status: data[i], path: data[i + 1] });
  return out;
}
// Use the exact preimage even for staged, historical and merge-base comparisons.
export async function diffBase(dir: string, patch: string) {
  const old = /^index ([a-f0-9]+)\.\.[a-f0-9]+/m.exec(patch)?.[1];
  if (!old || /^0+$/.test(old) || !/^@@ -\d+/m.test(patch)) return;
  return git(dir, "cat-file", "blob", old).catch(() => undefined);
}

export async function diff(dir: string, path: string, staged: boolean, range?: Range) {
  if (
    range?.mode === "stash" &&
    (await git(dir, "ls-tree", "-z", range.hash + "^3", "--", path).catch(() => ""))
  )
    return git(dir, "show", "--format=", "--root", range.hash + "^3", ...plain, "--", path);
  const args = range
    ? range.mode === "stash"
      ? ["diff", range.hash + "^1", range.hash]
      : diffArgs(range)
    : ["diff", ...(staged ? ["--cached"] : [])];
  if (
    !range &&
    !staged &&
    (await git(dir, "ls-files", "--others", "--exclude-standard", "-z", "--", path)) === path + "\0"
  ) {
    return git(dir, "diff", "--no-index", ...plain, "--", "/dev/null", path);
  }
  return git(dir, ...args, ...plain, "--unified=" + diffContext, "--", path);
}
