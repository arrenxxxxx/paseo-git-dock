import type { PluginTheme } from "@getpaseo/plugin";
import { useSettings } from "@getpaseo/plugin/client";
import { diffColors, dockColors, themeMode } from "./diff-colors";
import { defaultFolderRules } from "./folder-colors";
import { presets } from "./presets";

// Keep the host surface separate so "follow Paseo" can preview the real host mode.
export function useDockTheme(host: PluginTheme) {
  const settings = useSettings(diffColors);
  const hostSurface = host.colors.surface0;
  const values = settings.status === "ready" ? settings.values : undefined;
  const mode = themeMode(hostSurface, values?.mode);
  const spacious = values?.layout === "spacious";
  const colors = dockColors(mode, values);
  const toolbar = spacious ? presets[values.preset].dark : colors;
  const folderRules = values?.folderRules ?? defaultFolderRules;
  return { colors, toolbar, spacious, fontSize: host.fontSize, hostSurface, folderRules, mode };
}
