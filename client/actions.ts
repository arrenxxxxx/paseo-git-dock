import type { RpcOutput } from "@getpaseo/plugin";
import type { Branch, Operation, Inspection, Repo, refs, Range } from "../shared/api";
export type Choice = { name: string; hash: string };
export type Popup =
  | {
      kind: "refs";
      target: "branch" | "left" | "right" | "log";
      selected?: Branch;
    }
  | { kind: "split"; path: string }
  | { kind: "command"; text: string }
  | { kind: "new"; from: Choice }
  | { kind: "branch"; branch: Branch }
  | { kind: "push" | "pull" | "fetch"; hash?: string; target?: string }
  | { kind: "stash"; paths?: string[] }
  | { kind: "tools" | "remotes" | "worktrees" | "patch" }
  | { kind: "ignored" | "reflog" }
  | { kind: "commit"; hash: string }
  | { kind: "rewrite"; hash: string }
  | { kind: "read"; query: Inspection; title: string }
  | { kind: "tree"; hash: string }
  | { kind: "versions"; path: string }
  | { kind: "export"; range?: Range; staged?: boolean; path?: string };
export type DeskActions = {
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
