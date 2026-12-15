import { useRpc } from "@getpaseo/plugin/client";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { canEditPatch, run, type Operation, type Range, type Repo } from "../shared/api";
import { conflicted } from "./file-tree";
import { useLabels } from "./i18n";
import { Bar, Btn, Label, type useColors } from "./ui";

type Action = "stageBlock" | "unstageBlock" | "overwriteBlock";
export type Arrows = {
  left?: Action;
  right: Action;
  disabled: boolean;
  press: (action: Action, lines: number[]) => void;
};

export function useBlockActions(
  workspaceId: string,
  repo: Repo | undefined,
  disabled: boolean,
  colors: ReturnType<typeof useColors>,
) {
  const { t, feedback } = useLabels();
  const send = useRpc(run);
  const client = useQueryClient();
  const lock = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [undo, setUndo] = useState<{ token: string; action: Action; path: string }>();

  async function execute(
    op: Extract<Operation, { kind: "lines" | "undoBlock" }>,
    action: Action,
    path: string,
  ) {
    if (!repo || disabled || lock.current) return;
    lock.current = true;
    setPending(true);
    setError("");
    const { repo: id, head, current } = repo;
    try {
      const token = await send({ workspaceId, repo: id, head, current, op });
      setUndo(op.kind === "lines" ? { token, action, path } : undefined);
    } catch (e) {
      setError(feedback(String(e)));
    } finally {
      // Refetch in place so the list keeps its scroll offset and the current view mode.
      await client.invalidateQueries({
        predicate: ({ queryKey: [key, workspace, target, , , kind, range, file] }) => {
          if (workspace !== workspaceId) return false;
          if (key === "git-desk") return true;
          if (key === "git-desk-tab") {
            const tab = target as { repo: string; path: string; side: string };
            return tab.repo === id && tab.path === path && ["staged", "working", "local"].includes(tab.side);
          }
          if (key !== "git-desk-data" || target !== id) return false;
          const local = (range as Range | undefined)?.mode === "local";
          return (kind === "paths" && local) || (kind === "diff" && file === path && (!range || local));
        },
      });
      setPending(false);
      lock.current = false;
    }
  }

  function arrows(
    path: string,
    patch: { text: string; version: string },
    indexed: boolean,
    range?: Range,
  ): Arrows | undefined {
    if (!repo || (range && range.mode !== "local") || !canEditPatch(patch.text)) return;
    const entry = repo.files.find((f) => f.path === path);
    if (entry && conflicted(entry)) return;
    if (!range && entry?.status[indexed ? 0 : 1] !== "M") return;
    return {
      left: !indexed && !range ? "stageBlock" : undefined,
      right: indexed ? "unstageBlock" : "overwriteBlock",
      disabled: pending || disabled,
      press: (action, lines) =>
        void execute(
          {
            kind: "lines",
            block: true,
            path,
            version: patch.version,
            lines,
            mode: action === "stageBlock" ? "stage" : action === "unstageBlock" ? "unstage" : "rollback",
            base: range?.hash,
          },
          action,
          path,
        ),
    };
  }

  const bar = (error || undo || pending) && (
    <Bar>
      <Label grow color={error ? colors.statusDanger : colors.foregroundMuted}>
        {pending ? t("running") + "…" : error || (undo && t(undo.action) + " ✓ · " + undo.path)}
      </Label>
      {undo && !error && (
        <Btn
          icon="Undo2"
          disabled={disabled || pending}
          on={() => void execute({ kind: "undoBlock", token: undo.token }, undo.action, undo.path)}
        >
          {t("undoBlock")}
        </Btn>
      )}
      {!pending && <Btn on={() => (error ? setError("") : setUndo(undefined))}>×</Btn>}
    </Bar>
  );
  return { arrows, bar, pending };
}
