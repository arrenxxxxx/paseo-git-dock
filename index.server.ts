import type { PluginHandlerContext, PluginServerContext } from "@getpaseo/plugin/server";
import { discovery, defaultDepth } from "./shared/discovery";
import * as rpc from "./shared/api";
import { changes, diff, digest, discover, history, references, resolveRepo } from "./server/git";
import { apply } from "./server/actions";
import { inspect, create } from "./server/inspect";

async function root(ctx: PluginHandlerContext, id: string) {
  const path = (await ctx.paseo.workspaces.ref(id).refresh())?.workspaceDirectory;
  if (!path) throw Error("Workspace unavailable");
  return path;
}
export default function contribute(server: PluginServerContext) {
  const settings = server.registerSettings(discovery);
  async function depth(workspaceId: string) {
    const state = await settings.read();
    return state.status === "ready" ? state.values.depths[workspaceId] ?? defaultDepth : defaultDepth;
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
    const text = await diff(await repo(c, q), q.path, q.staged, q.range);
    return { text, version: digest(text) };
  });
  server.handle(rpc.run, async (q, c) => apply(await repo(c, q), q, await root(c, q.workspaceId)));
  return () => {};
}
