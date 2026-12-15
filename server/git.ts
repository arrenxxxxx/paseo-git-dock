import { execCommand } from "@getpaseo/plugin/server";
import { createHash } from "node:crypto";
import { lstat, readdir, realpath } from "node:fs/promises";
import { basename, join } from "node:path";
import type { Branch, Entry, Range, Repo } from "../shared/api";

export async function git(cwd: string, ...args: string[]) {
  try {
    const { stdout, stderr } = await execCommand(
      "git",
      [
        "--no-optional-locks",
        "--literal-pathspecs",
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
        },
      },
    );
    return stdout || (["fetch", "pull", "push", "switch"].includes(args[0]) ? stderr : "");
  } catch (e) {
    const err = e as { code?: number; stdout?: string; stderr?: string; message: string };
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
  const stat = await lstat(join(dir, ".git")).catch(() => null);
  return stat?.isDirectory() || stat?.isFile();
}
// Only direct, real child directories or the workspace root. Never trust a client cwd.
export async function resolveRepo(root: string, id: string) {
  if (id !== "." && (!id || id === ".." || /[\\/:\0]/.test(id))) throw Error("Invalid repository");
  const dir = join(await realpath(root), id);
  if (
    !(await lstat(dir)).isDirectory() ||
    !(await marker(dir)) ||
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
    name: basename(dir),
    current: header("head"),
    head: header("oid"),
    tracking: [header("upstream"), header("ab")].filter(Boolean).join(" "),
    files,
    index,
    error: "",
  };
}
export async function discover(root: string) {
  const dirs = await readdir(root, { withFileTypes: true });
  const pending = [
    ".",
    ...dirs.filter((d) => d.isDirectory() && d.name !== ".git").map((d) => d.name),
  ].values();
  const results: Repo[] = [];
  async function worker() {
    for (const repo of pending) {
      if (!(await marker(join(root, repo)))) continue;
      try {
        results.push(await status(await resolveRepo(root, repo), repo));
      } catch (e) {
        results.push({
          repo,
          name: basename(join(root, repo)),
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
  await Promise.all(Array.from({ length: 4 }, worker));
  return results.sort((a, b) => b.files.length - a.files.length || a.name.localeCompare(b.name));
}
export async function branches(dir: string): Promise<Branch[]> {
  const raw = await git(
    dir,
    "for-each-ref",
    "--sort=-committerdate",
    "--format=%(refname)%09%(objectname)%09%(upstream:short)%09%(symref)",
    "refs/heads",
    "refs/remotes",
    "refs/tags",
  );
  return raw
    .split("\n")
    .filter(Boolean)
    .flatMap((line) => {
      const [ref, hash, upstream, sym] = line.split("\t");
      return sym ? [] : [{ ref, name: ref.replace(/^refs\/(heads|remotes|tags)\//, ""), hash, upstream }];
    });
}
export async function references(dir: string) {
  const [list, raw] = await Promise.all([branches(dir), git(dir, "stash", "list", "--format=%H%x09%gs")]);
  return {
    branches: list,
    stashes: raw
      .trim()
      .split("\n")
      .filter(Boolean)
      .map((line) => ({ hash: line.split("\t")[0], title: line.slice(line.indexOf("\t") + 1) })),
  };
}
export async function history(dir: string, limit: number, tip?: string, exclude?: string) {
  return git(
    dir,
    "log",
    "--graph",
    "--date-order",
    "--decorate=short",
    "--format=%x1f%H%x1f%as%x1f%an%x1f%D%x1f%s",
    "-n",
    String(limit),
    ...(tip ? [tip] : ["--exclude=refs/stash", "--all"]),
    ...(exclude ? ["^" + exclude] : []),
    "--",
  );
}
function diffArgs(range: Range) {
  return range.mode === "commit"
    ? ["show", "--format=", "--root", "--diff-merges=first-parent", range.hash]
    : ["diff", range.left + (range.fork ? "..." : "..") + range.right];
}
const plain = ["--no-ext-diff", "--no-textconv", "--no-renames", "--no-color"];
export async function changes(dir: string, range: Range) {
  const data = records(await git(dir, ...diffArgs(range), ...plain, "--name-status", "-z", "--"));
  const out: Entry[] = [];
  for (let i = 0; i < data.length; i += 2) out.push({ status: data[i], path: data[i + 1] });
  return out;
}
export async function diff(dir: string, path: string, staged: boolean, range?: Range) {
  const args = range ? diffArgs(range) : ["diff", ...(staged ? ["--cached"] : [])];
  if (
    !range &&
    !staged &&
    (await git(dir, "ls-files", "--others", "--exclude-standard", "-z", "--", path)) === path + "\0"
  ) {
    return git(dir, "diff", "--no-index", ...plain, "--", "/dev/null", path);
  }
  return git(dir, ...args, ...plain, "--", path);
}
