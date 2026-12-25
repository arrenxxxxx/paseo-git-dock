import { defineRpc, defineSettings, type PluginTimelineItem } from "@getpaseo/plugin";
import { z } from "zod";
import { file, oid } from "./api";

export const chatSettings = defineSettings({
  id: "chat-diff",
  scope: "host",
  version: 1,
  schema: z.object({ enabled: z.boolean().default(false) }),
});

const sha = z.string().regex(/^[0-9a-f]{7,64}$/i);
const pathFilter = z.string().refine((p) => file.safeParse(p.replace(/\/$/, "")).success);
const common = {
  repo: z.union([z.literal("."), file]).optional(),
  paths: pathFilter.array().min(1).max(200).optional().describe(
    "Exact file paths or recursive directories relative to the repository root. Use / separators. No globs or partial names. Omit for all changed files.",
  ),
};
export const source = z.union([
  z.strictObject({ ...common, target: z.enum(["uncommitted", "staged"]) }),
  z.strictObject({ ...common, commit: sha }),
  z.strictObject({ ...common, from: sha, to: sha }),
  z.strictObject({ ...common, patchFile: file.refine((p) => /\.(patch|diff)$/i.test(p)) }),
]);
export type Source = z.infer<typeof source>;
// Provider tool schemas need an object at the root. Validate combinations with source.
export const diffInput = z.strictObject({
  ...common,
  target: z.enum(["uncommitted", "staged"]).optional(),
  commit: sha.optional(),
  from: sha.optional(),
  to: sha.optional(),
  patchFile: z.string().optional(),
});

export function parseTarget(input: z.infer<typeof diffInput>) {
  const { target, commit, from, to, patchFile } = input;
  return source.safeParse(
    [target, commit, from, to, patchFile].every((v) => v === undefined)
      ? { ...input, target: "uncommitted" }
      : input,
  );
}

export const appendDiff = defineRpc({
  name: "dock.append",
  input: z.object({ agentId: z.string().min(1), source }),
  output: z.boolean(),
});

const summary = z.object({
  status: z.string(),
  path: z.string(),
  added: z.number().nullable(),
  deleted: z.number().nullable(),
});
export type Summary = z.infer<typeof summary>;
export const chatDiff = defineRpc({
  name: "dock.chat",
  input: z.object({ workspaceId: z.string().min(1), source, path: file.optional() }),
  output: z.union([z.object({ files: summary.array(), from: oid.optional(), to: oid.optional() }), z.object({ text: z.string() })]),
});

export function splitChat(text: string): { items: PluginTimelineItem[] } | undefined {
  if (!text.includes("```git-dock")) return;
  const items: PluginTimelineItem[] = [];
  const lines = text.split(/\r?\n/);
  let start = 0;
  function prose(end: number) {
    const body = lines.slice(start, end).join("\n").trim();
    if (body) items.push({ type: "plugin", kind: "dock-text", version: 1, data: { text: body } });
  }
  for (let i = 0; i < lines.length; i++) {
    const fence = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(lines[i]);
    if (!fence) continue;
    const lang = fence[2].trim();
    if (lang === "ui" || lang === "app") return;
    const open = i;
    const end = new RegExp("^ {0,3}" + fence[1][0] + "{" + fence[1].length + ",}\\s*$");
    while (++i < lines.length && !end.test(lines[i])) {}
    if (i === lines.length || lang !== "git-dock" || fence[1] !== "```") continue;
    try {
      const data = source.parse(JSON.parse(lines.slice(open + 1, i).join("\n")));
      prose(open);
      items.push({ type: "plugin", kind: "dock-diff", version: 1, data });
      start = i + 1;
    } catch {
      /* Leave malformed examples in Markdown. */
    }
  }
  if (!start) return;
  prose(lines.length);
  return { items };
}
