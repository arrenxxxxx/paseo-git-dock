import { DockSettings } from "./client/DockSettings";
import { registerChat } from "./client/ChatDiff";
import type { PluginClientContext } from "@getpaseo/plugin/client";
import { diffParams, DiffTab } from "./client/DiffTab";
import { messages } from "./client/i18n";
import { Dock, dockParams } from "./client/Dock";
export default function contribute(client: PluginClientContext) {
  registerChat(client);
  client.addSettingsScreen({
    id: "chat-diff",
    title: "Git Dock",
    icon: "GitBranch",
    Component: DockSettings,
  });
  for (const [id, key, combo] of [
    ["branches", "gitBranches", "Mod+Shift+B"],
    ["push", "push", "Mod+Shift+K"],
    ["update", "update", "Mod+T"],
    ["log", "log", "Alt+9"],
    ["changes", "changes", "Alt+0"],
  ] as const) {
    client.addAction({ id, title: messages.message(key), context: "workspace" });
    client.addKeybinding({ action: id, combo, when: { scope: "dock" } });
  }
  client.addWorkspacePanel({
    id: "dock",
    title: "Git Dock",
    icon: "GitBranch",
    locations: ["workspace", "explorer"],
    params: dockParams,
    Component: Dock,
  });
  client.addWorkspacePanel({
    id: "file-diff",
    title: "Git Dock Diff",
    icon: "GitCompare",
    locations: ["workspace"],
    params: diffParams,
    identity: (p) => JSON.stringify([p.repo, p.path, p.side, p.from, p.to]),
    Component: DiffTab,
  });
  client.addCommandCenterItem({
    id: "open",
    title: "Git Dock",
    keywords: ["git", "branches", "diff", "log"],
    icon: "GitBranch",
    context: "workspace",
    onSelect: ({ openPanel }) => openPanel("dock"),
  });
  return () => {};
}
