import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const defaultDepth = 1;
export const discovery = defineSettings({
  id: "discovery",
  scope: "host",
  version: 1,
  schema: z.object({ depths: z.record(z.string(), z.int().nonnegative()).default({}) }),
});
