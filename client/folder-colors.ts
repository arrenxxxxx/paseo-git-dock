import { z } from "zod";

export const folderTones = [
  "violet",
  "link",
  "statusSuccess",
  "statusWarning",
  "yellow",
  "statusDanger",
  "foregroundMuted",
] as const;
// IDEA 2026.1 FileColor values from expUI_dark/light. Keep existing saved rule keys.
export const folderBackgrounds = {
  dark: {
    violet: "#3B3147",
    link: "#1D3D3B",
    statusSuccess: "#273828",
    statusWarning: "#45322B",
    yellow: "#3D3223",
    statusDanger: "#472B2B",
    foregroundMuted: "#35363B",
  },
  light: {
    violet: "#F5EDFF",
    link: "#DAF4F5",
    statusSuccess: "#E3F7E7",
    statusWarning: "#FFEFE3",
    yellow: "#FFF5DB",
    statusDanger: "#FFEBEC",
    foregroundMuted: "#F0F1F5",
  },
} satisfies Record<"light" | "dark", Record<(typeof folderTones)[number], string>>;

const rgb = z.array(z.number().int().min(0).max(255)).length(3);
export const folderRule = z.object({
  pattern: z.string(),
  tone: z.enum(folderTones),
  light: rgb.optional(),
  dark: rgb.optional(),
});
export type FolderRule = z.infer<typeof folderRule>;

export const defaultFolderRules: FolderRule[] = [
  { pattern: "test, tests, *-test, *-tests, *_test, *_tests, __tests__, spec", tone: "statusSuccess" },
];

type Mode = keyof typeof folderBackgrounds;

export function channels(hex: string) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}

export function folderColor(rule: FolderRule, mode: Mode) {
  const values = rule[mode];
  if (!values || !rgb.safeParse(values).success) return folderBackgrounds[mode][rule.tone];
  return (
    "#" +
    values
      .map((value) => value.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

export function patterns(value: string) {
  return value
    .split(/[,，]/)
    .map((s) => s.trim().replace(/^\/+|\/+$/g, ""))
    .filter(Boolean);
}

// Match complete directory segments at any depth. Only '*' is special, never a path separator.
export function folderMatcher(rules: FolderRule[], mode: Mode) {
  const compiled = rules.flatMap((rule) =>
    patterns(rule.pattern).map((value) => {
      const parts = value.split(/\*+/).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
      return {
        color: folderColor(rule, mode),
        match: new RegExp("(?:^|/)" + parts.join("[^/]*") + "/", "i"),
      };
    }),
  );
  // Folder rows include a trailing slash. File basenames are never considered.
  return (path: string) => compiled.find((rule) => rule.match.test(path))?.color;
}
