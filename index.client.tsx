import type { PluginClientContext } from "@getpaseo/plugin/client";
import { diffParams, DiffTab } from "./client/DiffTab";
import { messages } from "./client/i18n";
import { Desk } from "./client/Desk";
export default function contribute(client: PluginClientContext) {
  for (const [id, key, combo] of [
    ["branches", "gitBranches", "Mod+Shift+B"],
    ["push", "push", "Mod+Shift+K"],
    ["update", "update", "Mod+T"],
    ["log", "log", "Alt+9"],
    ["changes", "changes", "Alt+0"],
  ] as const) {
    client.addAction({ id, title: messages.message(key), context: "workspace" });
    client.addKeybinding({ action: id, combo, when: { scope: "desk" } });
  }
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
