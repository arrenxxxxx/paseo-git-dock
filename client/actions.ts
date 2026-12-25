import type { Anchor } from "./Menu";
import type { RpcOutput } from "@getpaseo/plugin";
import type { Branch, Operation, Inspection, Repo, refs, Range } from "../shared/api";
export type Choice = { name: string; hash: string; ref?: string };
export type Popup =
  | {
      kind: "refs";
      target: "branch" | "left" | "right" | "log";
      anchor: Anchor;
    }
  | { kind: "split"; path: string }
  | { kind: "command"; text: string }
  | { kind: "new"; from: Choice }
  | { kind: "branch"; branch: Branch; anchor: Anchor; sidebar?: boolean }
  | { kind: "fetch"; anchor: Anchor }
  | { kind: "push" | "pull"; hash?: string; target?: string }
  | { kind: "stash"; paths?: string[] }
  | { kind: "tools"; anchor: Anchor }
  | { kind: "remotes" | "worktrees" | "patch" }
  | { kind: "ignored" | "reflog" }
  | { kind: "commit"; hash: string; anchor: Anchor }
  | { kind: "rewrite"; hash: string }
  | { kind: "read"; query: Inspection; title: string }
  | { kind: "tree"; hash: string }
  | { kind: "versions"; path: string }
  | { kind: "export"; range?: Range; staged?: boolean; path?: string };
export type DockActions = {
  logTip?: Choice;
  favorites: string[];
  favorite: (ref: string) => void;
  repo: Repo;
  refs?: RpcOutput<typeof refs>;
  scope: { workspaceId: string; repo: string };
  revision: number;
  show: (p?: Popup) => void;
  run: (title: string, op: Operation) => void;
  plan: (title: string, op: Operation, details: string) => void;
  compare: (a: Choice, b?: Choice, local?: boolean) => void;
  history: (branch?: Choice, path?: string) => void;
  pick: (target: "branch" | "left" | "right" | "log", b: Branch) => void;
  openTree: (path: string) => void;
};
export const short = (hash: string) => hash.slice(0, 8);
export const at = (hash: string) => ({ name: short(hash), hash });
