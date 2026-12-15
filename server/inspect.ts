import { mkdtemp, rm, writeFile, readFile, realpath, lstat } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { canRestore, type Inspection, type Repo } from "../shared/api";
import { git, plain, diffArgs, digest, status } from "./git";

export async function temporary<T>(use: (path: string) => Promise<T>) {
  const temp = await mkdtemp(join(tmpdir(), "git-desk-"));
  try {
    return await use(join(temp, "data"));
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

export async function vacant(root: string, folder: string) {
  const path = join(await realpath(root), folder);
  if (await lstat(path).catch(() => null)) throw Error("[git-desk:folderExistsChooseAnother]");
  return path;
}
export async function create(root: string, q: { folder?: string; url?: string }) {
  if (q.url && !q.folder) throw Error("[git-desk:cloneNeedsANewFolder]");
  const path = q.folder ? await vacant(root, q.folder) : await realpath(root);
  if (!q.folder && (await lstat(join(path, ".git")).catch(() => null)))
    throw Error("[git-desk:alreadyInitialized]");
  return q.url ? git(root, "clone", "--", q.url, path) : git(root, "init", "--", path);
}

export function applyPatch(dir: string, text: string, reverse: boolean, check = false, cached = false) {
  return temporary(async (path) => {
    await writeFile(path, text);
    return git(
      dir,
      "apply",
      ...(check ? ["--check"] : []),
      ...(reverse ? ["--reverse"] : []),
      ...(cached ? ["--cached"] : []),
      "--whitespace=nowarn",
      "--",
      path,
    );
  });
}

export async function sequence(dir: string, start: string) {
  const raw = await git(dir, "log", "-501", "--format=%H%x09%P%x09%s", "HEAD", "--");
  const rows = raw
    .trimEnd()
    .split("\n")
    .map((l) => {
      const [hash, parents, ...subject] = l.split("\t");
      return { hash, parents, subject: subject.join(" ") };
    });
  const index = rows.findIndex((r) => r.hash === start);
  if (index < 0 || index >= 500 || rows.slice(0, index + 1).some((r) => r.parents.includes(" ")))
    throw Error("[git-desk:selectALinearRangeWithin]");
  return rows.slice(0, index + 1).reverse();
}

export async function workingFile(dir: string, path: string) {
  const file = join(dir, path);
  const stat = await lstat(file).catch(() => null);
  if (!stat) return null;
  if (!stat.isFile() || stat.nlink !== 1 || (await realpath(file)) !== file || stat.size > 4000000)
    throw Error("[git-desk:regularFilesUpToMb]");
  return readFile(file, "utf8");
}
export async function versions(dir: string, path: string) {
  const entries = (await git(dir, "ls-files", "--stage", "-z", "--", path)).split("\0").filter(Boolean);
  const read = async (n: number) => {
    const row = entries.find((s) => s.endsWith(" " + n + "\t" + path));
    if (!row) return null;
    const data = await git(dir, "cat-file", "blob", row.split(" ")[1]);
    return data;
  };
  const [base, ours, theirs, index, working] = await Promise.all([
    read(1),
    read(2),
    read(3),
    read(0),
    workingFile(dir, path),
  ]);
  const head = await git(dir, "show", "HEAD:" + path).catch(() => null);
  const binary = [base, ours, theirs, index, working, head].some((s) => s && /[\0\uFFFD]/.test(s));
  return {
    base,
    ours,
    theirs,
    index,
    working,
    head,
    binary,
    conflict: entries.some((s) => /^\d+ \w+ [123]\t/.test(s)),
    version: digest(JSON.stringify([entries, working])),
  };
}
export async function excludePath(dir: string) {
  return (await git(dir, "rev-parse", "--path-format=absolute", "--git-path", "info/exclude")).trimEnd();
}
// Bind confirmation to the exact paths, index and working bytes, including binary files.
export async function restoreVersion(dir: string, paths: string[], repo: Repo) {
  const files = new Map(repo.files.map((f) => [f.path, f]));
  const modified: string[] = [];
  for (const path of paths) {
    const entry = files.get(path);
    if (!entry || !canRestore(entry)) throw Error("[git-desk:stale]");
    const file = join(dir, path);
    const stat = await lstat(file).catch((e) => {
      if (e.code !== "ENOENT") throw e;
      return null;
    });
    if (entry.status[1] === "D") {
      // A new untracked directory can occupy the name of a deleted file.
      if (stat) throw Error("[git-desk:stale]");
    } else {
      if (!stat?.isFile() || (await realpath(file)) !== file) throw Error("[git-desk:stale]");
      modified.push(path);
    }
  }
  const hashes = modified.length ? await git(dir, "hash-object", "--no-filters", "--", ...modified) : "";
  return digest(JSON.stringify([repo.head, repo.index, paths, modified, hashes]));
}

export async function inspect(dir: string, q: Inspection): Promise<string> {
  switch (q.kind) {
    case "restoreVersion":
      return restoreVersion(dir, q.paths, await status(dir, "."));
    case "versions":
      return JSON.stringify(await versions(dir, q.path));
    case "details":
      return git(dir, "show", "-s", "--format=%B", q.hash);
    case "blame":
      return git(dir, "blame", "-w", "-M", "--date=short", ...(q.hash ? [q.hash] : []), "--", q.path);
    case "tree":
      return git(dir, "ls-tree", "-r", "--name-only", "-z", q.hash);
    case "content":
      return git(dir, "show", (q.index ? "" : (q.hash ?? "HEAD")) + ":" + q.path);
    case "sequence":
      return JSON.stringify(await sequence(dir, q.hash));
    case "reflog":
      return git(dir, "reflog", "-150", "--format=%H%x09%gd%x09%gs");
    case "ignored":
      return git(dir, "ls-files", "--others", "--ignored", "--exclude-standard", "-z");
    case "exclude":
      return readFile(await excludePath(dir), "utf8").catch(() => "");
    case "outgoing":
      return git(
        dir,
        "log",
        "--oneline",
        "-100",
        q.hash ?? "HEAD",
        ...(q.base ? ["^" + q.base] : ["--not", "--remotes"]),
        "--",
      );
    case "export":
      return git(
        dir,
        ...(q.range ? diffArgs(q.range) : ["diff", ...(q.staged ? ["--cached"] : [])]),
        ...plain,
        "--binary",
        "-p",
        ...(q.range?.mode === "stash" ? [] : ["--", ...(q.path ? [q.path] : [])]),
      );
    case "checkPatch":
      await applyPatch(dir, q.text, q.reverse, true);
      return "[git-desk:patchCheckPassed]";
  }
}
