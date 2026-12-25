import { lstat, readFile } from "node:fs/promises";
import { join } from "node:path";
import { diff, diffArgs, git, plain } from "./git";
import type { Source, Summary } from "../shared/chat";

async function patchFile(dir: string, path: string, selected?: string) {
  let name = dir;
  for (const part of path.split(/[\\/]/)) {
    name = join(name, part);
    if ((await lstat(name)).isSymbolicLink()) throw Error("Invalid patch path");
  }
  const stat = await lstat(name);
  if (!stat.isFile() || stat.size > 8 * 1024 * 1024) throw Error("Expected a patch file up to 8 MiB");
  const contents = await readFile(name, "utf8");
  const files: Summary[] = [];
  for (const block of contents.split(/(?=^diff --git )/m)) {
    if (!block.startsWith("diff --git ")) continue;
    const file =
      /^\+\+\+ b\/(.+?)\t?$/m.exec(block)?.[1] ??
      /^--- a\/(.+?)\t?$/m.exec(block)?.[1] ??
      /^diff --git a\/.+ b\/(.+)$/m.exec(block)?.[1];
    if (!file) continue;
    if (selected === file) return { text: block };
    const body = block.slice(block.search(/^@@ /m));
    const binary = /^(Binary files |GIT binary patch)/m.test(block);
    files.push({
      status: /^(new file mode |--- \/dev\/null)/m.test(block)
        ? "A"
        : /^(deleted file mode |\+\+\+ \/dev\/null)/m.test(block)
          ? "D"
          : "M",
      path: file,
      added: binary ? null : (body.match(/^\+/gm) ?? []).length,
      deleted: binary ? null : (body.match(/^-/gm) ?? []).length,
    });
  }
  if (!files.length && contents.trim()) throw Error("Expected a git diff patch");
  return selected ? { text: "" } : { files };
}

export async function readChat(dir: string, s: Source, path?: string): Promise<
  | { files: Summary[]; from?: string; to?: string; text?: never }
  | { text: string; files?: never; from?: never; to?: never }
> {
  const matches = (name: string) =>
    !s.paths || s.paths.some((p) => name === p || name.startsWith(p.endsWith("/") ? p : p + "/"));
  if (path && !matches(path)) throw Error("Invalid file selection");
  if ("patchFile" in s) {
    const result = await patchFile(dir, s.patchFile, path);
    if (result.files && s.paths) result.files = result.files.filter((f) => matches(f.path));
    return result;
  }
  const commit = async (hash: string) => (await git(dir, "rev-parse", "--verify", hash + "^{commit}")).trim();
  let args: string[];
  const live = "target" in s && s.target === "uncommitted";
  const from = "from" in s ? await commit(s.from) : undefined;
  const to = "commit" in s ? await commit(s.commit) : "to" in s ? await commit(s.to) : undefined;
  if (from && to) args = ["diff", from, to];
  else if (to) args = diffArgs({ mode: "commit", hash: to });
  else if (!live) args = ["diff", "--cached"];
  else {
    const head = await git(dir, "rev-parse", "--verify", "HEAD").catch(() => "");
    // On an unborn branch use the empty tree so staged files include later edits.
    const base =
      head.trim() ||
      (
        await git(dir, "hash-object", "-t", "tree", process.platform === "win32" ? "NUL" : "/dev/null")
      ).trim();
    args = ["diff", base];
  }
  if (path) {
    if (
      live &&
      (await git(dir, "ls-files", "--others", "--exclude-standard", "-z", "--", path)) === path + "\0"
    )
      return { text: await diff(dir, path, false) };
    return { text: await git(dir, ...args, ...plain, "--", path) };
  }
  const output = await git(dir, ...args, ...plain, "--raw", "--numstat", "-z", "--");
  const files: Summary[] = [];
  // With --no-renames every raw header has one NUL-delimited path before numstat.
  const records = output.split("\0");
  const statuses = new Map<string, string>();
  let i = 0;
  while (records[i]?.startsWith(":")) {
    statuses.set(records[i + 1], records[i].split(" ").pop()!);
    i += 2;
  }
  for (const line of records.slice(i)) {
    const match = /^(\d+|-)\t(\d+|-)\t([\s\S]+)$/.exec(line);
    if (match)
      files.push({
        status: statuses.get(match[3]) ?? "M",
        path: match[3],
        added: match[1] === "-" ? null : Number(match[1]),
        deleted: match[2] === "-" ? null : Number(match[2]),
      });
  }
  if (live) {
    const others = await git(dir, "ls-files", "--others", "--exclude-standard", "-z");
    for (const name of others.split("\0"))
      if (name && !statuses.has(name)) files.push({ status: "?", path: name, added: null, deleted: null });
  }
  return { from, to, files: s.paths ? files.filter((f) => matches(f.path)) : files };
}
