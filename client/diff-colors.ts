import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";
import { folderRule } from "./folder-colors";
import { presetNames, presets } from "./presets";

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
export const defaults = { light: presets.paper.light.diff, dark: presets.paper.dark.diff };
const preset = z.enum(presetNames);
export const diffColors = defineSettings({
  id: "diff-colors",
  scope: "device",
  version: 1,
  schema: z.object({
    folderRules: z.array(folderRule).optional(),
    layout: z.enum(["compact", "spacious"]).default("compact"),
    sideBySide: z.boolean().optional(),
    wrapLines: z.boolean().default(true),
    mode: z.enum(colorModes).default("followTheme"),
    preset: z.preprocess((name) => (name === "observatory" ? "paper" : name), preset.default("paper")),
    // Keep v1 custom colors on the default preset; other presets get independent overrides.
    custom: z.partialRecord(preset, z.object({ light: palette, dark: palette }).partial()).optional(),
    light: palette.default(defaults.light),
    dark: palette.default(defaults.dark),
  }),
});

type Preferences = z.infer<typeof diffColors.schema>;

export function dockColors(mode: Mode, values?: Preferences) {
  const name = values?.preset ?? "paper";
  const base = presets[name][mode];
  const diff = values?.custom?.[name]?.[mode] ?? (name === "paper" ? values?.[mode] : undefined);
  return diff ? { ...base, diff } : base;
}

export function updateDiff(values: Preferences, mode: Mode, diff: Palette): Preferences {
  const { preset, custom } = values;
  if (preset === "paper" && !custom?.paper) return { ...values, [mode]: diff };
  return { ...values, custom: { ...custom, [preset]: { ...custom?.[preset], [mode]: diff } } };
}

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
