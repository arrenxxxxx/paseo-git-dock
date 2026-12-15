import type { PluginClientContext } from "@getpaseo/plugin/client";
import { diffParams, DiffTab } from "./client/DiffTab";
import { Desk } from "./client/Desk";
export default function contribute(client: PluginClientContext) {
  client.addWorkspacePanel({
    id: "desk",
    title: "Git Desk",
    icon: "GitBranch",
    locations: ["workspace", "explorer"],
    Component: Desk,
  });
  client.addWorkspacePanel({
    id: "file-diff",
    title: "Git Desk Diff",
    icon: "GitCompare",
    locations: ["workspace"],
    params: diffParams,
    identity: (p) => JSON.stringify([p.repo, p.path, p.side, p.from, p.to]),
    Component: DiffTab,
  });
  client.addCommandCenterItem({
    id: "open",
    title: "Git Desk",
    keywords: ["git", "branches", "diff", "log"],
    icon: "GitBranch",
    context: "workspace",
    onSelect: ({ openPanel }) => openPanel("desk"),
  });
  return () => {};
}
