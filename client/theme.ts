import type { PluginTheme } from "@getpaseo/plugin";
import { useSettings } from "@getpaseo/plugin/client";
import { diffColors, themeMode } from "./diff-colors";

const palettes = {
  dark: {
    surface0: "#1E1F22",
    surface1: "#212630",
    surface2: "#2B3340",
    border: "#394353",
    foreground: "#EBEFF5",
    foregroundMuted: "#ABB8C9",
    accent: "#346BC1",
    accentForeground: "#FFFFFF",
    statusSuccess: "#6FDCB5",
    statusWarning: "#F1C47A",
    statusDanger: "#FFA49E",
    link: "#8AB7FF",
    selected: "#273F61",
    input: "#171B22",
  },
  light: {
    surface0: "#FFFFFF",
    surface1: "#F5F7FB",
    surface2: "#EAF0F8",
    border: "#DDE3EC",
    foreground: "#1D2A3D",
    foregroundMuted: "#596A80",
    accent: "#2861BE",
    accentForeground: "#FFFFFF",
    statusSuccess: "#08785C",
    statusWarning: "#905B07",
    statusDanger: "#B63737",
    link: "#245CB5",
    selected: "#DEEBFF",
    input: "#FFFFFF",
  },
};

// Keep the host surface separate so "follow Paseo" can preview the real host mode.
export function useDeskTheme(host: PluginTheme) {
  const settings = useSettings(diffColors);
  const hostSurface = host.colors.surface0;
  const mode = themeMode(hostSurface, settings.status === "ready" ? settings.values.mode : undefined);
  return { colors: palettes[mode], fontSize: host.fontSize, hostSurface };
}
