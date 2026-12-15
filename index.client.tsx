import type { PluginClientContext } from "@getpaseo/plugin/client";
import { Desk } from "./client/Desk";
export default function contribute(client: PluginClientContext) {
  client.addWorkspacePanel({
    id: "desk",
    title: "Git Desk",
    icon: "GitBranch",
    locations: ["workspace", "explorer"],
    Component: Desk,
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
