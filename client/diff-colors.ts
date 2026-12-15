import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const hex = /^#[0-9a-f]{6}$/i;
const color = z.string().regex(hex);
const palette = z.object({
  unchanged: color,
  added: color,
  deleted: color,
  modified: color,
  inlineDeleted: color,
  inlineAdded: color,
  connector: color,
});
export type Palette = z.infer<typeof palette>;
export type Mode = "light" | "dark";
export const colorModes = ["light", "dark", "followTheme"] as const;
export const defaults: Record<Mode, Palette> = {
  light: {
    unchanged: "#FFFFFF",
    added: "#E6F4E4",
    deleted: "#FDE8E7",
    modified: "#DCEBFC",
    inlineDeleted: "#F8BABB",
    inlineAdded: "#A9DFB0",
    connector: "#A9CAEF",
  },
  dark: {
    unchanged: "#15171D",
    added: "#18352E",
    deleted: "#3B232D",
    modified: "#22334C",
    inlineDeleted: "#803B51",
    inlineAdded: "#23604D",
    connector: "#345078",
  },
};
export const diffColors = defineSettings({
  id: "diff-colors",
  scope: "device",
  version: 1,
  schema: z.object({
    mode: z.enum(colorModes).default("followTheme"),
    light: palette.default(defaults.light),
    dark: palette.default(defaults.dark),
  }),
});

function luminance(value: string = "#FFFFFF") {
  if (/^#[a-f0-9]{3}$/i.test(value)) value = value.replace(/[a-f0-9]/gi, (x) => x + x);
  const channels = hex.test(value)
    ? [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16))
    : value
        .match(/^rgba?\(\s*(\d+)\D+(\d+)\D+(\d+)/i)
        ?.slice(1)
        .map(Number);
  if (!channels) return value.toLowerCase() === "black" ? 0 : 1;
  const [r, g, b] = channels.map((n) => {
    const v = n / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function themeMode(background: string, preference: (typeof colorModes)[number] = "followTheme"): Mode {
  if (preference !== "followTheme") return preference;
  return luminance(background) < 0.18 ? "dark" : "light";
}
// Respect the host foreground when it is readable on a user-defined background.
export function ink(background: string, foreground: string) {
  const bg = luminance(background),
    fg = luminance(foreground);
  if (foreground && (Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05) >= 4.5) return foreground;
  return bg > 0.179 ? "#000000" : "#FFFFFF";
}
