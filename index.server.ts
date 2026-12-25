import { randomUUID } from "node:crypto";
import { defineAgentTool } from "@getpaseo/plugin/server";
import { chatSettings, chatDiff, appendDiff, diffInput, parseTarget, type Source } from "./shared/chat";
import { readChat } from "./server/chat";
import type { PluginHandlerContext, PluginServerContext } from "@getpaseo/plugin/server";
import { discovery, defaultDepth, scanDepth } from "./shared/discovery";
import * as rpc from "./shared/api";
import { changes, diff, diffBase, digest, discover, history, references, resolveRepo } from "./server/git";
import { apply } from "./server/actions";
import { inspect, create } from "./server/inspect";

async function root(ctx: PluginHandlerContext, id: string) {
  const path = (await ctx.paseo.workspaces.ref(id).refresh())?.workspaceDirectory;
  if (!path) throw Error("Workspace unavailable");
  return path;
}
export default function contribute(server: PluginServerContext) {
  const settings = server.registerSettings(discovery);
  const chat = server.registerSettings(chatSettings);
  async function append(paseo: PluginHandlerContext["paseo"], agentId: string, data: Source) {
    await paseo.agents.ref(agentId).timeline.append({
      type: "plugin",
      kind: "dock-diff",
      version: 1,
      id: randomUUID(),
      data,
    });
  }
  server.handle(appendDiff, async ({ agentId, source }, { paseo }) => {
    await append(paseo, agentId, source);
    return true;
  });
  async function enabled() {
    const state = await chat.read();
    return state.status === "ready" && state.values.enabled;
  }
  // Paseo folds rows before the final assistant reply into turn details.
  const pending = new Map<string, Source[]>();
  server.addHook("agent.turn.after", async ({ agent, outcome }, { paseo }) => {
    const cards = pending.get(agent.id);
    if (!cards) return;
    pending.delete(agent.id);
    if (outcome.kind !== "completed") return;
    for (const card of cards) await append(paseo, agent.id, card);
  });
  const showDiff = defineAgentTool({
    name: "show_git_diff",
    description:
      "Show a Git Dock diff card in chat. Use {} for uncommitted changes, target staged, commit SHA, from/to SHAs, or repo-relative patchFile. repo is workspace-relative. paths accepts exact files or recursive directories relative to the repo root (e.g. [\"cloudbank-ags\"]). No globs or partial names. Omit paths for all changed files. Don't repeat the diff in text.",
    input: diffInput,
    async execute(input, { agent }) {
      if (!(await enabled())) return { isError: true, text: "Git Dock AI diffs are disabled." };
      const result = parseTarget(input);
      if (!result.success) return { isError: true, text: "Choose one diff source and valid relative paths." };
      pending.set(agent.id, [...(pending.get(agent.id) ?? []), result.data]);
      return { text: "Diff card queued for display after the final reply." };
    },
  });
  server.addHook("agent.open.before", async ({ request }) => {
    if (
      request.purpose !== "interactive" ||
      request.background ||
      !request.workspaceId ||
      !request.capabilities.tools ||
      request.capabilities.disabledTools.includes(showDiff.name) ||
      !(await enabled())
    )
      return request;
    return { ...request, tools: [...request.tools, showDiff] };
  });
  server.handle(chatDiff, async (q, c) =>
    readChat(await repo(c, { workspaceId: q.workspaceId, repo: q.source.repo ?? "." }), q.source, q.path),
  );
  async function depth(workspaceId: string) {
    const state = await settings.read();
    return state.status === "ready" ? scanDepth(state.values, workspaceId) : defaultDepth;
  }
  async function repo(ctx: PluginHandlerContext, q: { workspaceId: string; repo: string }) {
    return resolveRepo(await root(ctx, q.workspaceId), q.repo, await depth(q.workspaceId));
  }
  server.handle(rpc.create, async (q, c) => create(await root(c, q.workspaceId), q));
  server.handle(rpc.inspect, async (q, c) => inspect(await repo(c, q), q.query));
  server.handle(rpc.scan, async (q, c) => discover(await root(c, q.workspaceId), await depth(q.workspaceId)));
  server.handle(rpc.refs, async (q, c) => references(await repo(c, q), await root(c, q.workspaceId)));
  server.handle(rpc.log, async (q, c) => history(await repo(c, q), q.limit, q.tip, q.exclude, q.filters));
  server.handle(rpc.changed, async (q, c) => changes(await repo(c, q), q.range));
  server.handle(rpc.patch, async (q, c) => {
    const dir = await repo(c, q);
    const text = await diff(dir, q.path, q.staged, q.range);
    return { text, version: digest(text), base: await diffBase(dir, text) };
  });
  server.handle(rpc.run, async (q, c) => apply(await repo(c, q), q, await root(c, q.workspaceId)));
  return () => {};
}
