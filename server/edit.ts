import { writeFile, appendFile, realpath, lstat } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { canEditPatch, type Operation, type Repo } from "../shared/api";
import { git, gitEnv, digest, diff } from "./git";
import { applyPatch, temporary, sequence, versions, excludePath } from "./inspect";

export async function rewrite(dir: string, op: Extract<Operation, { kind: "rewrite" }>) {
  const rows = await sequence(dir, op.start);
  const ids = op.steps.map((s) => s.hash);
  if (ids.length !== rows.length || rows.some((r) => !ids.includes(r.hash)))
    throw Error("[git-desk:commitRangeChanged]");
  const rewords = op.steps.filter((s) => s.action === "reword");
  if (rewords.length > 1 || (rewords.length && !op.message)) throw Error("[git-desk:rewordOneCommitAtA]");
  const first = op.steps.find((s) => s.action !== "drop");
  if (!first || ["squash", "fixup"].includes(first.action)) throw Error("[git-desk:keepAFirstCommitBefore]");
  return temporary(async (path) => {
    await writeFile(path, op.steps.map((s) => s.action + " " + s.hash + "\n").join(""));
    // Git adds the todo filename as the last argument. Only validated OIDs and actions enter the todo.
    const env: NodeJS.ProcessEnv = {
      GIT_SEQUENCE_EDITOR: 'cp "$DESK_TODO"',
      DESK_TODO: path,
    };
    if (rewords.length) {
      await writeFile(path + ".msg", op.message + "\n");
      env.GIT_EDITOR = 'cp "$DESK_TODO.msg"';
      if (op.steps.some((s) => s.action === "squash")) throw Error("[git-desk:rewordAndSquashSeparately]");
    }
    return gitEnv(
      dir,
      env,
      "rebase",
      "-i",
      "--no-autosquash",
      "--no-rebase-merges",
      rows[0].parents || "--root",
    );
  });
}

// Build a partial patch from the current server diff. The client supplies line numbers only.
export function selectLines(patch: string, lines: number[], reverse: boolean) {
  const parts = patch.split("\n");
  const first = parts.findIndex((l) => l.startsWith("@@ "));
  if (
    first < 0 ||
    parts.some((l) => /^(new file|deleted file|old mode|new mode|Binary)/.test(l)) ||
    patch.includes("\uFFFD")
  )
    throw Error("[git-desk:onlyPlainTextEditsSupported]");
  const selected = new Set(lines);
  let output = parts.slice(0, first).join("\n") + "\n",
    delta = 0,
    found = 0;
  for (let i = first; i < parts.length - 1;) {
    const match = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(parts[i++]);
    if (!match) throw Error("[git-desk:cannotLocateHunk]");
    const body: string[] = [];
    let changed = false,
      keep = false,
      old = 0,
      next = 0;
    while (i < parts.length - 1 && !parts[i].startsWith("@@ ")) {
      let line = parts[i];
      if (line.startsWith("\\")) {
        if (keep) body.push(line);
        i++;
        continue;
      }
      keep = true;
      if (/^[+-]/.test(line)) {
        if (selected.has(i)) {
          changed = true;
          found++;
        } else if (line[0] === (reverse ? "-" : "+")) keep = false;
        else line = " " + line.slice(1);
      }
      if (keep) {
        body.push(line);
        if (line[0] !== "+") old++;
        if (line[0] !== "-") next++;
      }
      i++;
    }
    if (!changed) continue;
    const source = Number(match[reverse ? 2 : 1]);
    const a = reverse ? source - delta : source,
      b = reverse ? source : source + delta;
    output += "@@ -" + a + "," + old + " +" + b + "," + next + " @@\n" + body.join("\n") + "\n";
    delta += next - old;
  }
  if (!found || found !== selected.size) throw Error("[git-desk:selectionExpired]");
  return output;
}
type Undo = {
  token: string;
  dir: string;
  head: string;
  current: string;
  path: string;
  patch: string;
  reverse: boolean;
  cached: boolean;
  before: string;
  after: string;
};
// Only the newest token in a comparison can be used. Never evict individual steps.
const recent = new Map<string, Undo[]>();
const targetVersion = (dir: string, path: string, cached: boolean) =>
  cached
    ? git(dir, "ls-files", "--stage", "-z", "--", path)
    : git(dir, "hash-object", "--no-filters", "--", path);

function history(dir: string, token: string, repo: Repo) {
  const stack = recent.get(token);
  const last = stack?.at(-1);
  if (!stack || !last || last.dir !== dir || last.head !== repo.head || last.current !== repo.current)
    throw Error("[git-desk:undoExpired]");
  return stack;
}

export async function undoBlock(dir: string, token: string, repo: Repo, all = false) {
  const stack = history(dir, token, repo);
  const steps = stack.slice(all ? 0 : -1).reverse();
  // Check every target before writing anything, including edits made between two steps.
  const expected = new Map<string, string>();
  for (const step of steps) {
    const key = Number(step.cached) + step.path;
    const version = expected.get(key) ?? await targetVersion(dir, step.path, step.cached);
    if (version !== step.after) throw Error("[git-desk:diffChangedRefresh] " + step.path);
    expected.set(key, step.before);
  }
  const applied: Undo[] = [];
  try {
    for (const step of steps) {
      if (steps.length > 1 && step.after !== await targetVersion(dir, step.path, step.cached))
        throw Error("[git-desk:diffChangedRefresh] " + step.path);
      await applyPatch(dir, step.patch, !step.reverse, false, step.cached);
      applied.push(step);
    }
  } catch (error) {
    // Restore completed steps only while their targets still match our own writes.
    for (const step of applied.reverse()) {
      if (step.before === await targetVersion(dir, step.path, step.cached))
        await applyPatch(dir, step.patch, step.reverse, false, step.cached);
    }
    throw error;
  }
  recent.delete(token);
  stack.length -= steps.length;
  if (stack.length) recent.set(stack.at(-1)!.token, stack);
  return "";
}

export async function lines(dir: string, op: Extract<Operation, { kind: "lines" }>, repo: Repo) {
  if (op.base && op.mode !== "rollback") throw Error("[git-desk:selectionExpired]");
  const patch = await diff(dir, op.path, op.mode === "unstage", op.base ? { mode: "local", hash: op.base } : undefined);
  if (digest(patch) !== op.version) throw Error("[git-desk:diffChangedRefresh]");
  if (!canEditPatch(patch) || (await git(dir, "ls-files", "-u", "--", op.path)))
    throw Error("[git-desk:onlyPlainTextEditsSupported]");
  const reverse = op.mode !== "stage";
  const cached = op.mode !== "rollback";
  const partial = selectLines(patch, op.lines, reverse);
  if (!op.block) return applyPatch(dir, partial, reverse, false, cached);
  const stack = op.previous ? history(dir, op.previous, repo) : [];
  const before = await targetVersion(dir, op.path, cached);
  await applyPatch(dir, partial, reverse, false, cached);
  const token = randomUUID();
  const after = await targetVersion(dir, op.path, cached);
  if (op.previous) recent.delete(op.previous);
  if (recent.size >= 32) recent.delete(recent.keys().next().value!);
  stack.push({ token, dir, head: repo.head, current: repo.current, path: op.path, patch: partial, reverse, cached, before, after });
  recent.set(token, stack);
  return token;
}
export async function resolveConflict(dir: string, op: Extract<Operation, { kind: "resolve" }>) {
  const v = await versions(dir, op.path);
  if (!v.conflict || v.version !== op.version) throw Error("[git-desk:conflictChangedRefresh]");
  if (op.side === "edited") {
    if (v.binary || op.text === undefined || v.working === null) throw Error("[git-desk:cannotEditFile]");
    await writeFile(join(dir, op.path), op.text);
  } else if (v[op.side] === null) return git(dir, "rm", "--", op.path);
  else await git(dir, "checkout", "--" + op.side, "--", op.path);
  return git(dir, "add", "--", op.path);
}
export async function ignore(dir: string, path: string, local: boolean) {
  if (/[\n\r]/.test(path)) throw Error("[git-desk:lineBreaksInPathsUnsupported]");
  const target = local ? await excludePath(dir) : join(dir, ".gitignore");
  const st = await lstat(target).catch(() => null);
  if (st && (!st.isFile() || st.nlink !== 1 || (await realpath(target)) !== target))
    throw Error("[git-desk:ignoreFileMustBeRegular]");
  await appendFile(target, "\n/" + path.replace(/[\\*?\[\] ]/g, "\\$&") + "\n");
  return "[git-desk:updated] " + target;
}
