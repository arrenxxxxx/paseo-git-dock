import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

const str = z.string();
const oid = str.regex(/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/);
const file = str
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
const branch = z.object({ ref: str, name: str, hash: oid, upstream: str });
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
export type Branch = z.infer<typeof branch>;
export const scan = defineRpc({ name: "desk.scan", input: z.object(workspace), output: info.array() });
export const refs = defineRpc({
  name: "desk.refs",
  input: z.object(scope),
  output: z.object({ branches: branch.array(), stashes: z.array(z.object({ hash: oid, title: str })) }),
});
export const log = defineRpc({
  name: "desk.log",
  input: z.object({
    ...scope,
    tip: oid.optional(),
    exclude: oid.optional(),
    limit: z.number().int().min(1).max(1000),
  }),
  output: str,
});
const range = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("commit"), hash: oid }),
  z.object({ mode: z.literal("compare"), left: oid, right: oid, fork: z.boolean() }),
]);
export type Range = z.infer<typeof range>;
export const changed = defineRpc({
  name: "desk.changed",
  input: z.object({ ...scope, range }),
  output: item.array(),
});
export const patch = defineRpc({
  name: "desk.patch",
  input: z.object({ ...scope, range: range.optional(), path: file, staged: z.boolean() }),
  output: z.object({ text: str, version: oid }),
});
const name = str
  .min(1)
  .max(512)
  .regex(/^[^-\s\x00-\x1f][^\s\x00-\x1f]*$/);
const op = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("stage"), paths: file.array().min(1) }),
  z.object({ kind: z.literal("unstage"), paths: file.array().min(1) }),
  z.object({ kind: z.literal("commit"), message: str.trim().min(1).max(10000), index: oid }),
  z.object({ kind: z.literal("restore"), path: file, version: oid }),
  z.object({ kind: z.literal("new"), name, from: oid }),
  z.object({ kind: z.literal("checkout"), ref: name }),
  z.object({ kind: z.literal("rebase"), ref: name }),
  z.object({ kind: z.literal("continue"), operation: progress }),
  z.object({ kind: z.literal("abort"), operation: progress }),
  z.object({ kind: z.literal("merge"), ref: name }),
  z.object({ kind: z.literal("rename"), name }),
  z.object({ kind: z.literal("delete"), ref: name }),
  z.object({ kind: z.literal("pick"), hash: oid }),
  z.object({ kind: z.literal("revert"), hash: oid }),
  z.object({ kind: z.literal("tag"), name, hash: oid }),
  z.object({ kind: z.literal("stash"), message: str.max(500) }),
  z.object({ kind: z.literal("apply"), hash: oid }),
  z.object({ kind: z.literal("fetch") }),
  z.object({ kind: z.literal("pull") }),
  z.object({ kind: z.literal("push") }),
]);
export const run = defineRpc({
  name: "desk.run",
  input: z.object({ ...scope, current: str, head: str, op }),
  output: str,
});
export type Operation = z.infer<typeof op>;
