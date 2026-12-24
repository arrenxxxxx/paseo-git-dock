import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const defaultDepth = 1;
export const discovery = defineSettings({
  id: "discovery",
  scope: "host",
  version: 1,
  schema: z.object({
    defaultDepth: z.int().nonnegative().default(defaultDepth),
    depths: z.record(z.string(), z.int().nonnegative()).default({}),
  }),
});

export function scanDepth(values: z.infer<typeof discovery.schema>, workspaceId: string) {
  return values.depths[workspaceId] ?? values.defaultDepth;
}
