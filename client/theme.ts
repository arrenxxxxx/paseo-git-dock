import type { PluginTheme } from "@getpaseo/plugin";
import { useSettings } from "@getpaseo/plugin/client";
import { diffColors, themeMode } from "./diff-colors";

const palettes = {
  dark: {
    surface0: "#101115",
    surface1: "#15171D",
    surface2: "#242833",
    border: "#2B2F39",
    foreground: "#E9EAF0",
    foregroundMuted: "#99A3B7",
    accent: "#426BC4",
    accentForeground: "#FFFFFF",
    statusSuccess: "#62DFBD",
    statusWarning: "#EFBA72",
    statusDanger: "#FA849B",
    link: "#85B6FF",
    selected: "#20334C",
    input: "#1C1F27",
    violet: "#B9A4FF",
    primary: "#58D9B7",
    onPrimary: "#102F29",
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
    violet: "#7052BC",
    primary: "#08785C",
    onPrimary: "#FFFFFF",
  },
};

// Keep the host surface separate so "follow Paseo" can preview the real host mode.
export function useDockTheme(host: PluginTheme) {
  const settings = useSettings(diffColors);
  const hostSurface = host.colors.surface0;
  const mode = themeMode(hostSurface, settings.status === "ready" ? settings.values.mode : undefined);
  return { colors: palettes[mode], fontSize: host.fontSize, hostSurface };
}
