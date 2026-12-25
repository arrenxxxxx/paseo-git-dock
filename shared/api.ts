import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

const str = z.string();
export const oid = str.regex(/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/);
export const file = str
  .min(1)
  .refine(
    (p) =>
      !p.includes("\0") &&
      !p.split(/[\\/]/).some((s) => !s || s === ".." || s === "." || s.toLowerCase() === ".git") &&
      !/^[A-Za-z]:/.test(p),
  );
const workspace = { workspaceId: str.min(1) };
const scope = { ...workspace, repo: str.min(1) };
const item = z.object({ path: str, status: str });
const branch = z.object({
  merged: z.boolean().optional(),
  ref: str,
  name: str,
  hash: oid,
  upstream: str,
});
const progress = z.enum(["rebase", "merge", "cherry-pick", "revert"]);
const info = z.object({
  repo: str,
  name: str,
  current: str,
  head: str,
  tracking: str,
  operation: progress.optional(),
  index: str,
  files: item.array(),
  error: str,
});
export type Repo = z.infer<typeof info>;
export type Entry = z.infer<typeof item>;
export const canRestore = (f: Entry) => /^[ MAD][MD]$/.test(f.status);
export type Branch = z.infer<typeof branch>;
export const scan = defineRpc({
  name: "dock.scan",
  input: z.object(workspace),
  output: info.array(),
});
export const refs = defineRpc({
  name: "dock.refs",
  input: z.object(scope),
  output: z.object({
    branches: branch.array(),
    stashes: z.array(z.object({ hash: oid, title: str })),
    remotes: z.array(z.object({ name: str, url: str })),
    trees: z.array(
      z.object({
        path: str,
        name: str,
        branch: str,
        hash: str,
        removable: z.boolean(),
        repo: str.optional(),
      }),
    ),
    shallow: z.boolean(),
  }),
});
const filters = z.object({
  author: str.optional(),
  text: str.optional(),
  since: str.optional(),
  until: str.optional(),
  path: file.optional(),
  firstParent: z.boolean().optional(),
  noMerges: z.boolean().optional(),
  follow: z.boolean().optional(),
});
export type Filters = z.infer<typeof filters>;
export const log = defineRpc({
  name: "dock.log",
  input: z.object({
    ...scope,
    tip: oid.optional(),
    exclude: oid.optional(),
    limit: z.number().int().min(1).max(100000),
    filters: filters.optional(),
  }),
  output: str,
});
const range = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("local"), hash: oid }),
  z.object({ mode: z.literal("stash"), hash: oid }),
  z.object({ mode: z.literal("commit"), hash: oid }),
  z.object({
    mode: z.literal("compare"),
    left: oid,
    right: oid,
    fork: z.boolean(),
  }),
]);
export type Range = z.infer<typeof range>;
export const diffContext = 4;
// Only a single regular file with unchanged mode can be edited in the gutter.
export function canEditPatch(text: string) {
  return /^index [0-9a-f]+\.\.[0-9a-f]+ 100(644|755)$/m.test(text) &&
    /^@@ -/m.test(text) && !/[\0\uFFFD]/.test(text) && text.lastIndexOf("\ndiff --git ") < 0;
}
export const changed = defineRpc({
  name: "dock.changed",
  input: z.object({ ...scope, range }),
  output: item.array(),
});
export const patch = defineRpc({
  name: "dock.patch",
  input: z.object({
    ...scope,
    range: range.optional(),
    path: file,
    staged: z.boolean(),
  }),
  output: z.object({ text: str, version: oid, base: str.optional() }),
});
const name = str
  .min(1)
  .max(512)
  .regex(/^[^-\s\x00-\x1f][^\s\x00-\x1f]*$/);
const message = str.trim().min(1).max(10000);
const paths = file.array().min(1);
const remote = str.regex(/^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/);
const url = str
  .trim()
  .max(2048)
  .regex(/^(?:https?:\/\/|ssh:\/\/|git:\/\/|[\w.-]+@[\w.-]+:|\/)[^\r\n\0]+$/);
const folder = file.refine((s) => !/[\\/:]/.test(s) && !s.startsWith("-"));
const target = { remote, branch: name };
const methods = z.enum(["ff-only", "merge", "rebase"]);
const step = z.object({
  hash: oid,
  action: z.enum(["pick", "drop", "squash", "fixup", "edit", "reword"]),
});
export type Step = z.infer<typeof step>;
export const create = defineRpc({
  name: "dock.create",
  input: z.object({
    ...workspace,
    folder: folder.optional(),
    url: url.optional(),
  }),
  output: str,
});
const inspection = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("restoreVersion"), paths }),
  z.object({ kind: z.literal("blame"), path: file, hash: oid.optional() }),
  z.object({
    kind: z.literal("content"),
    path: file,
    hash: oid.optional(),
    index: z.boolean().optional(),
  }),
  z.object({ kind: z.literal("tree"), hash: oid }),
  z.object({ kind: z.literal("details"), hash: oid }),
  z.object({ kind: z.literal("sequence"), hash: oid }),
  z.object({ kind: z.literal("ignored") }),
  z.object({ kind: z.literal("exclude") }),
  z.object({ kind: z.literal("reflog") }),
  z.object({
    kind: z.literal("outgoing"),
    hash: oid.optional(),
    base: oid.optional(),
  }),
  z.object({
    kind: z.literal("export"),
    range: range.optional(),
    staged: z.boolean().optional(),
    path: file.optional(),
  }),
  z.object({
    kind: z.literal("checkPatch"),
    text: str.max(4000000),
    reverse: z.boolean(),
  }),
  z.object({ kind: z.literal("versions"), path: file }),
]);
export type Inspection = z.infer<typeof inspection>;
export const inspect = defineRpc({
  name: "dock.inspect",
  input: z.object({ ...scope, query: inspection }),
  output: str,
});
const op = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("stage"), paths }),
  z.object({ kind: z.literal("split"), path: file, message: message.optional() }),
  z.object({ kind: z.literal("syncRewrite"), ref: name, hash: oid }),
  z.object({ kind: z.literal("saveExclude"), text: str.max(1000000), previous: str.max(1000000) }),
  z.object({ kind: z.literal("intent"), paths }),
  z.object({ kind: z.literal("unstage"), paths }),
  z.object({ kind: z.literal("addIgnored"), path: file }),
  z.object({ kind: z.literal("ignore"), path: file, local: z.boolean() }),
  z.object({ kind: z.literal("untrack"), path: file }),
  z.object({ kind: z.literal("restore"), path: file, version: oid }),
  z.object({ kind: z.literal("restorePaths"), paths, version: oid }),
  z.object({
    kind: z.literal("lines"),
    path: file,
    version: oid,
    lines: z.number().int().nonnegative().array().min(1),
    mode: z.enum(["stage", "unstage", "rollback"]),
    block: z.boolean().optional(),
    previous: str.uuid().optional(),
    base: oid.optional(),
  }),
  z.object({ kind: z.literal("undoBlock"), token: str.uuid(), all: z.boolean().optional() }),
  z.object({
    kind: z.literal("applyPatch"),
    text: str.min(1).max(4000000),
    reverse: z.boolean(),
  }),
  z.object({
    kind: z.literal("resolve"),
    path: file,
    version: oid,
    side: z.enum(["ours", "theirs", "edited"]),
    text: str.max(4000000).optional(),
  }),
  z.object({ kind: z.literal("unresolve"), path: file }),
  z.object({ kind: z.literal("getFile"), path: file, hash: oid }),
  z.object({
    kind: z.literal("commit"),
    message,
    index: z.union([oid, z.literal("")]),
    amend: z.boolean().optional(),
    signoff: z.boolean().optional(),
    sign: z.boolean().optional(),
    author: str.regex(/^[^<>\r\n]+ <[^<>\s]+@[^<>\s]+>$/).optional(),
    only: paths.optional(),
    push: z.boolean().optional(),
    skipHooks: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal("new"),
    name,
    from: oid,
    stay: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal("checkout"),
    ref: name,
    local: name.optional(),
    rebase: z.boolean().optional(),
    update: z.boolean().optional(),
  }),
  z.object({ kind: z.literal("detach"), hash: oid }),
  z.object({
    kind: z.literal("rebase"),
    ref: name,
    autoStash: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal("rewrite"),
    start: oid,
    steps: step.array().min(1).max(500),
    message: message.optional(),
  }),
  z.object({
    kind: z.literal("fixup"),
    hash: oid,
    squash: z.boolean(),
    index: oid,
  }),
  z.object({ kind: z.literal("continue"), operation: progress }),
  z.object({ kind: z.literal("abort"), operation: progress }),
  z.object({ kind: z.literal("skip"), operation: progress }),
  z.object({
    kind: z.literal("merge"),
    ref: name,
    mode: z.enum(["ff-only", "no-ff", "squash", "no-commit"]).optional(),
  }),
  z.object({ kind: z.literal("rename"), name, ref: name.optional() }),
  z.object({
    kind: z.literal("delete"),
    ref: name,
    force: z.boolean().optional(),
  }),
  z.object({ kind: z.literal("cleanup"), refs: name.array().min(1) }),
  z.object({ kind: z.literal("upstream"), ref: name.optional() }),
  z.object({
    kind: z.literal("pick"),
    hash: oid,
    noCommit: z.boolean().optional(),
    mainline: z.number().int().positive().optional(),
  }),
  z.object({
    kind: z.literal("revert"),
    hash: oid,
    noCommit: z.boolean().optional(),
    mainline: z.number().int().positive().optional(),
  }),
  z.object({
    kind: z.literal("reset"),
    hash: oid,
    mode: z.enum(["soft", "mixed", "hard", "keep", "merge"]),
  }),
  z.object({ kind: z.literal("undo") }),
  z.object({
    kind: z.literal("tag"),
    name,
    hash: oid,
    message: message.optional(),
    force: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal("tagDelete"),
    ref: name,
    remote: remote.optional(),
  }),
  z.object({ kind: z.literal("tagPush"), ref: name, remote }),
  z.object({
    kind: z.literal("stash"),
    message: str.max(500),
    paths: paths.optional(),
    keep: z.boolean().optional(),
    tracked: z.boolean().optional(),
    shelf: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal("apply"),
    hash: oid,
    index: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal("pop"),
    hash: oid,
    index: z.boolean().optional(),
  }),
  z.object({ kind: z.literal("drop"), hash: oid }),
  z.object({ kind: z.literal("unstashAs"), hash: oid, name }),
  z.object({ kind: z.literal("clear"), hashes: oid.array().min(1) }),
  z.object({ kind: z.literal("remoteAdd"), remote, url }),
  z.object({ kind: z.literal("remoteEdit"), remote, url }),
  z.object({ kind: z.literal("remoteRename"), remote, name: remote }),
  z.object({ kind: z.literal("remoteRemove"), remote }),
  z.object({ kind: z.literal("remoteDelete"), ...target, hash: oid }),
  z.object({
    kind: z.literal("fetch"),
    remote: remote.optional(),
    prune: z.boolean().optional(),
    unshallow: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal("pull"),
    target: z.object(target).optional(),
    method: methods.optional(),
    autoStash: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal("push"),
    target: z.object(target).optional(),
    hash: oid.optional(),
    track: z.boolean().optional(),
    force: z.boolean().optional(),
    tags: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal("worktreeAdd"),
    folder,
    hash: oid,
    name: name.optional(),
  }),
  z.object({ kind: z.literal("worktreeRemove"), folder, hash: oid }),
]);
export const run = defineRpc({
  name: "dock.run",
  input: z.object({ ...scope, current: str, head: str, op }),
  output: str,
});
export type Operation = z.infer<typeof op>;
