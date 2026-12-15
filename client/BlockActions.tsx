import { useRpc } from "@getpaseo/plugin/client";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { canEditPatch, run, type Operation, type Range, type Repo } from "../shared/api";
import { conflicted } from "./file-tree";
import { useLabels } from "./i18n";
import { Bar, Btn, Label, type useColors } from "./ui";

type Lines = Extract<Operation, { kind: "lines" }>;
type Step = { token: string; action: Action; path: string };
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
  comparison: string,
) {
  const { t, feedback } = useLabels();
  const send = useRpc(run);
  const client = useQueryClient();
  const lock = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [histories, setHistories] = useState<Record<string, Step[]>>({});
  const [dismissed, dismiss] = useState<string>();
  const key = JSON.stringify([repo?.repo, repo?.current, repo?.head, comparison]);
  const stack = histories[key] ?? [];
  const undo = stack.at(-1);
  const paths = new Set(stack.map((item) => item.path));

  async function execute(op: Lines | Extract<Operation, { kind: "undoBlock" }>) {
    if (!repo || disabled || lock.current) return;
    lock.current = true;
    setPending(true);
    setError("");
    dismiss(undefined);
    const affected = op.kind === "lines" ? [op.path] : op.all ? [...paths] : [undo!.path];
    const { repo: id, head, current } = repo;
    try {
      const token = await send({ workspaceId, repo: id, head, current, op });
      let next: Step[];
      if (op.kind === "lines") {
        const action =
          op.mode === "stage" ? "stageBlock" : op.mode === "unstage" ? "unstageBlock" : "overwriteBlock";
        next = [...stack, { token, action, path: op.path }];
      } else next = op.all ? [] : stack.slice(0, -1);
      setHistories((all) => ({ ...all, [key]: next }));
    } catch (e) {
      if (String(e).includes("[git-desk:undoExpired]"))
        setHistories((all) => ({ ...all, [key]: [] }));
      setError(feedback(String(e)));
    } finally {
      // Refetch in place so the list keeps its scroll offset and the current view mode.
      await client.invalidateQueries({
        predicate: ({ queryKey: [key, workspace, target, , , kind, range, file] }) => {
          if (workspace !== workspaceId) return false;
          if (key === "git-desk") return true;
          if (key === "git-desk-tab") {
            const tab = target as { repo: string; path: string; side: string };
            return (
              tab.repo === id &&
              affected.includes(tab.path) &&
              ["staged", "working", "local"].includes(tab.side)
            );
          }
          if (key !== "git-desk-data" || target !== id) return false;
          const local = (range as Range | undefined)?.mode === "local";
          return (
            (kind === "paths" && local) ||
            (kind === "diff" && typeof file === "string" && affected.includes(file) && (!range || local))
          );
        },
      });
      setPending(false);
      lock.current = false;
    }
  }

  function applyLines(op: Lines) {
    return execute({ ...op, block: true, previous: undo?.token });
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
        void applyLines({
          kind: "lines",
          path,
          version: patch.version,
          lines,
          mode: action === "stageBlock" ? "stage" : action === "unstageBlock" ? "unstage" : "rollback",
          base: range?.hash,
        }),
    };
  }

  const undoOne = undo && (
    <Btn
      icon="Undo2"
      disabled={disabled || pending}
      on={() => void execute({ kind: "undoBlock", token: undo.token })}
    >
      {t("undoBlock")}
    </Btn>
  );
  const controls = undo && (
    <>
      {undoOne}
      {stack.length > 1 && (
        <Btn
          icon="RotateCcw"
          disabled={disabled || pending}
          on={() => void execute({ kind: "undoBlock", token: undo.token, all: true })}
        >
          {t("undoAllBlocks")} ({stack.length})
          {paths.size > 1 ? " · " + t("filesCount") + " " + paths.size : ""}
        </Btn>
      )}
    </>
  );
  const bar = (error || pending || (undo && dismissed !== undo.token)) && (
    <Bar>
      <Label grow color={error ? colors.statusDanger : colors.foregroundMuted}>
        {pending ? t("running") + "…" : error || (undo && t(undo.action) + " ✓ · " + undo.path)}
      </Label>
      {!error && undoOne}
      {!pending && (
        <Btn
          on={() => {
            setError("");
            dismiss(undo?.token);
          }}
        >
          ×
        </Btn>
      )}
    </Bar>
  );
  return { arrows, applyLines, controls, bar, pending };
}
