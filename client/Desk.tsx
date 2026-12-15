import { logArgs } from "../shared/log";
import { useLabels } from "./i18n";
import type { PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import {
  useRpc,
  useActionScope,
  useActionHandler,
  useTabState,
  useWorkspaceLayout,
} from "@getpaseo/plugin/client";
import { ScrollView, FlatList } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { View, Pressable } from "react-native";
import { z } from "zod";
import * as api from "../shared/api";
import type { Repo, Branch, Operation, Range, Entry } from "../shared/api";
import { BranchList, BranchDialog } from "./Branches";
import { CommitBox, StashForm, StashList } from "./Changes";
import { Init, Sync, Manage } from "./Sync";
import { Split, CommitMenu, Reader, Rewrite, PatchForm } from "./Revision";
import { short, type Choice, type DeskActions, type Popup } from "./actions";
import { Dialog, MenuRow, Tab, Theme, Label, Bar, Btn, Strip, Field, Note, useColors, fill } from "./ui";
import { conflicted, hasHistory, hasThreeVersions, staged, stageAction } from "./file-tree";
import { Files } from "./Files";
import { diffTarget } from "./DiffTab";
import { Diff } from "./Diff";
import { useBlockActions } from "./BlockActions";
import { Log } from "./Log";

const tabSchema = z.object({ repo: z.string() });
export function Desk({ workspaceId, theme, tab, layout }: PluginWorkspacePanelProps) {
  const { t, locale } = useLabels();

  const [saved, save] = useTabState(tab, tabSchema, { repo: "" });
  const [picked, pick] = useState<string>();
  const [size, width] = useState(0);
  const [show, toggle] = useState(false);
  const [filter, set] = useState("");
  const [init, create] = useState(false);
  const [revision, bump] = useState(0);
  const scan = useRpc(api.scan);
  const list = useQuery({
    queryKey: ["git-desk", workspaceId],
    queryFn: () => scan({ workspaceId }),
    retry: false,
    refetchOnWindowFocus: false,
  });
  const rows = list.data ?? [],
    id = picked ?? saved.repo;
  const active = rows.find((r) => r.repo === id) ?? (!id ? rows[0] : undefined);
  useEffect(() => {
    if (!id && active) pick(active.repo);
  }, [id, active]);
  const narrow = layout.compact || (size > 0 && size < 760);
  const refresh = () => {
    bump((n) => n + 1);
    void list.refetch();
  };
  return (
    <Theme.Provider value={theme}>
      <View
        onLayout={(e) => width(e.nativeEvent.layout.width)}
        style={{
          ...fill,
          direction: locale === "ar" ? "rtl" : "ltr",
          backgroundColor: theme.colors.surface0,
        }}
      >
        <Bar>
          <Btn icon="Layers" wide active={show} on={() => toggle(!show)}>
            {active?.name ?? t("selectRepository")} · {rows.length}
            {" " + t("repos")}
          </Btn>
          {active && !narrow && (
            <Label grow color={theme.colors.foregroundMuted}>
              {active.current} {active.tracking}
            </Label>
          )}
          <Btn icon="Plus" on={() => create(true)}>
            {t("repository")}
          </Btn>
          <Btn icon="RefreshCw" on={refresh} disabled={list.isFetching}>
            {list.isFetching ? t("scanning") + "…" : t("refresh")}
          </Btn>
        </Bar>
        {init && (
          <Init
            workspaceId={workspaceId}
            close={() => create(false)}
            done={(repo) => {
              create(false);
              pick(repo);
              save({ repo });
              refresh();
            }}
          />
        )}
        {list.error && <Note error>{list.error.message}</Note>}
        {!list.isPending && !rows.length && <Note>{t("noRepo")}</Note>}
        {(show || !active) && rows.length > 0 && (
          <View style={{ maxHeight: "55%", backgroundColor: theme.colors.surface1 }}>
            <Field value={filter} set={set} hint={t("searchRepositoriesOrBranches")} />
            <FlatList
              data={rows.filter((r) =>
                (r.name + " " + r.current).toLowerCase().includes(filter.toLowerCase()),
              )}
              keyExtractor={(r) => r.repo}
              renderItem={({ item: r }) => (
                <Pressable
                  onPress={() => {
                    pick(r.repo);
                    save({ repo: r.repo });
                    toggle(false);
                    set("");
                  }}
                  style={{
                    flexDirection: "row",
                    padding: 8,
                    gap: 6,
                    backgroundColor: r === active ? theme.colors.surface2 : undefined,
                  }}
                >
                  <Label grow bold>
                    {r.name}
                  </Label>
                  <Label grow color={theme.colors.foregroundMuted}>
                    {r.current}
                  </Label>
                  <Label color={r.error ? theme.colors.statusDanger : theme.colors.statusSuccess}>
                    {r.error ? "!" : t("filesCount") + " " + r.files.length}
                  </Label>
                </Pressable>
              )}
            />
          </View>
        )}
        {active &&
          (active.error ? (
            <Note error>{active.error}</Note>
          ) : (
            <Workspace
              key={workspaceId + ":" + active.repo}
              {...{ workspaceId, repo: active, revision, refresh, narrow }}
              wide={!narrow && size >= 1050}
              openTree={(path) => {
                const child = rows.find((x) => x.repo === path);
                if (child) {
                  pick(child.repo);
                  save({ repo: child.repo });
                } else toggle(true);
              }}
            />
          ))}
      </View>
    </Theme.Provider>
  );
}

type Mode = "changes" | "log" | "compare" | "stash" | "console";
type Confirm = {
  title: string;
  op: Operation;
  details: string;
  head: string;
  current: string;
};
type Props = {
  workspaceId: string;
  repo: Repo;
  revision: number;
  refresh: () => void;
  narrow: boolean;
  wide: boolean;
  openTree: (path: string) => void;
};
const initial = "(initial)";
const tabs: Mode[] = ["changes", "log", "compare", "stash", "console"];
function Workspace({ workspaceId, repo: r, revision, refresh, narrow, wide, openTree }: Props) {
  const { t, feedback, locale } = useLabels();

  const c = useColors(),
    scope = { workspaceId, repo: r.repo };
  const panels = useWorkspaceLayout(workspaceId);
  const key = ["git-desk-data", workspaceId, r.repo, revision, r.head];
  const [favorites, setFavorites] = useState<string[]>([]);
  const [message, write] = useState<string>(),
    [amend, setAmend] = useState(false);
  const [mode, switchTo] = useState<Mode>("changes"),
    [popup, show] = useState<Popup>(),
    [confirm, ask] = useState<Confirm>();
  const [left, setLeft] = useState<Choice>(),
    [right, setRight] = useState<Choice>(),
    [local, working] = useState(false),
    [fork, setFork] = useState(false);
  const [direction, direct] = useState<"left" | "right">(),
    [tip, setTip] = useState<Choice>(),
    [commit, select] = useState<string>(),
    [pin, setPin] = useState<string>(),
    [limit, more] = useState(150);
  const [filters, filter] = useState<api.Filters>({}),
    [draft, edit] = useState<api.Filters>(),
    [sidebar, side] = useState(true);
  const [path, setPath] = useState(""),
    [preferIndex, setIndex] = useState(false),
    [stash, setStash] = useState<string>();
  const [running, lock] = useState(""),
    [notice, report] = useState(""),
    [failure, fail] = useState(false),
    [journal, record] = useState<string[]>([]);
  const [manual, toggle] = useState(false),
    [checked, check] = useState<string[]>([]),
    [serial, clear] = useState(0);
  const readRefs = useRpc(api.refs),
    readLog = useRpc(api.log),
    readFiles = useRpc(api.changed),
    readPatch = useRpc(api.patch),
    send = useRpc(api.run);
  const refs = useQuery({
    queryKey: [...key, "refs"],
    queryFn: () => readRefs(scope),
    retry: false,
  });
  const branches = refs.data?.branches ?? [];
  const current = r.head === initial ? undefined : { name: r.current, hash: r.head };
  const a = left ?? current;
  const other =
    branches.find((x) => x.name === r.tracking.split(" ")[0] && x.hash !== a?.hash) ??
    branches.find((x) => x.hash !== a?.hash && x.ref.startsWith("refs/heads/")) ??
    branches.find((x) => x.hash !== a?.hash);
  const b = local ? undefined : (right ?? other);
  const selectedStash = refs.data?.stashes.find((x) => x.hash === stash) ?? refs.data?.stashes[0];
  const range: Range | undefined =
    mode === "log" && commit
      ? { mode: "commit", hash: commit }
      : mode === "compare" && a
        ? local
          ? { mode: "local", hash: a.hash }
          : b && a.hash !== b.hash
            ? { mode: "compare", left: a.hash, right: b.hash, fork }
            : undefined
        : mode === "stash" && selectedStash
          ? { mode: "stash", hash: selectedStash.hash }
          : undefined;
  const comparison = range?.mode === "local" ? range.hash : mode;
  const blocks = useBlockActions(workspaceId, r, !!running, c, comparison);
  const busy = running || (blocks.pending ? t("running") : "");
  const log = useQuery({
    queryKey: [...key, "log", tip?.hash, limit, filters],
    queryFn: () => readLog({ ...scope, tip: tip?.hash, limit, filters }),
    enabled: mode === "log",
    retry: false,
  });
  const only = useQuery({
    queryKey: [...key, "only", a?.hash, b?.hash, direction, limit],
    queryFn: () =>
      readLog({
        ...scope,
        tip: direction === "left" ? a!.hash : b!.hash,
        exclude: direction === "left" ? b!.hash : a!.hash,
        limit,
      }),
    enabled: !!direction && range?.mode === "compare",
    retry: false,
  });
  const files = useQuery({
    queryKey: [...key, "paths", range],
    queryFn: () => readFiles({ ...scope, range: range! }),
    enabled: !!range,
    retry: false,
  });
  const entries = mode === "changes" ? r.files : (files.data ?? []);
  const file = entries.find((x) => x.path === path);
  const hasIndex = mode === "changes" && !!file && staged(file);
  const bothSides = hasIndex && file.status[1] !== " ";
  const index = hasIndex && (!bothSides || preferIndex);
  const patch = useQuery({
    queryKey: [...key, "diff", range, path, index],
    queryFn: () => readPatch({ ...scope, range, path, staged: index }),
    enabled: !!file && (!!range || mode === "changes"),
    retry: false,
  });
  const err = only.error || refs.error || log.error || files.error || patch.error;
  const selected = checked.filter((p) => r.files.some((f) => f.path === p && !conflicted(f)));
  const [savedPaths, savePaths] = useState<Partial<Record<Mode, { path: string; index: boolean }>>>({});
  function choose(f: Entry, staged: boolean) {
    setPath(f.path);
    setIndex(staged);
  }
  function switchMode(next: Mode, reset = false) {
    if (next !== mode) savePaths({ ...savedPaths, [mode]: { path, index } });
    const saved = reset ? undefined : savedPaths[next];
    if (next !== mode || reset) {
      setPath(saved?.path ?? "");
      setIndex(saved?.index ?? false);
    }
    show(undefined);
    ask(undefined);
    switchTo(next);
    direct(undefined);
  }
  function plan(title: string, op: Operation, details: string) {
    ask({ title, op, details, head: r.head, current: r.current });
  }
  async function execute({ title, head, current, op }: Confirm) {
    if (busy) return;
    if (op.kind === "lines") {
      ask(undefined);
      if (head !== r.head || current !== r.current) {
        fail(true);
        report(t("stale"));
        return;
      }
      return blocks.applyLines(op);
    }
    lock(title);
    show(undefined);
    ask(undefined);
    report("");
    fail(false);
    let output = "";
    try {
      const result = await send({ ...scope, op, head, current });
      output = feedback(result.trim()) || t("done");
      report(title + " ✓");
      if (op.kind === "commit") {
        clear((v) => v + 1);
        write(undefined);
        setAmend(false);
        check([]);
      }
      if ((op.kind === "stage" || op.kind === "unstage") && op.paths.includes(path))
        setIndex(op.kind === "stage");
      if (
        [
          "checkout",
          "new",
          "detach",
          "reset",
          "rewrite",
          "split",
          "syncRewrite",
          "undo",
          "rebase",
          "rename",
        ].includes(op.kind)
      ) {
        select(undefined);
        setTip(undefined);
        setPin(undefined);
        setLeft(undefined);
        setRight(undefined);
        setPath("");
      }
    } catch (e) {
      output = feedback(String(e));
      if (String(e).includes("[git-desk:committedPushFailed]")) {
        write(undefined);
        setAmend(false);
        check([]);
      }
      report(output);
      fail(true);
    } finally {
      record((old) =>
        [new Date().toLocaleTimeString() + "  " + title + " · " + current + "\n" + output, ...old].slice(
          0,
          100,
        ),
      );
      refresh();
      lock("");
    }
  }
  function run(title: string, op: Operation) {
    show(undefined);
    void execute({ title, op, head: r.head, current: r.current, details: "" });
  }
  function compare(x: Choice, y?: Choice, work = false) {
    setLeft(x);
    setRight(y);
    working(work);
    setFork(false);
    switchMode("compare", true);
  }
  function history(x?: Choice, path?: string) {
    setTip(x);
    filter(path ? { path, follow: true } : {});
    select(undefined);
    more(150);
    switchMode("log", true);
  }
  function pick(target: "left" | "right" | "log" | "branch", x: Branch) {
    if (target === "branch") return show({ kind: "branch", branch: x });
    if (target === "log") return history(x);
    if (target === "left") {
      if (x.hash === b?.hash) setRight(a);
      setLeft(x);
    }
    if (target === "right") {
      if (x.hash === a?.hash && b) setLeft(b);
      setRight(x);
      working(false);
    }
    direct(undefined);
    setPath("");
    show(undefined);
  }
  const d: DeskActions = {
    favorites,
    favorite: (ref) =>
      setFavorites(favorites.includes(ref) ? favorites.filter((f) => f !== ref) : [...favorites, ref]),
    repo: r,
    scope,
    refs: refs.data,
    revision,
    show,
    plan,
    run,
    compare,
    history,
    pick,
    openTree: (p) => {
      show(undefined);
      openTree(p);
    },
  };
  function stage(f: Entry, add = !staged(f)) {
    if (conflicted(f)) return show({ kind: "versions", path: f.path });
    run(t(stageAction(f, !add)), {
      kind: add ? "stage" : "unstage",
      paths: [f.path],
    });
  }
  function extra(f: Entry, staged: boolean): [string, string, () => void][] {
    const path = f.path,
      hash = range?.mode === "compare" ? range.right : range?.hash;
    const choices: [string, string, () => void][] = [];
    if (mode === "changes") {
      if (conflicted(f))
        choices.push([
          t("markResolved"),
          "Check",
          () => plan(t("markResolved"), { kind: "stage", paths: [path] }, path),
        ]);
      if (f.status === "??")
        choices.push(
          [t("intentToAdd"), "Plus", () => run(t("intentToAdd"), { kind: "intent", paths: [path] })],
          [t("addToGitignore"), "EyeOff", () => run(t("ignore"), { kind: "ignore", path, local: false })],
          [t("ignoreLocally"), "EyeOff", () => run(t("ignore"), { kind: "ignore", path, local: true })],
        );
      else if (!conflicted(f)) {
        if (hasThreeVersions(f))
          choices.push([t("compareThreeVersions"), "Columns3", () => show({ kind: "versions", path })]);
        choices.push([
          t("stopTracking"),
          "Minus",
          () => plan(t("stopTracking"), { kind: "untrack", path }, t("keepLocalFileAndStage") + " " + path),
        ]);
      }
      choices.push([t("stashFile") + "…", "Archive", () => show({ kind: "stash", paths: [path] })]);
      if (staged && r.operation)
        choices.push([
          t("restoreConflict") + "…",
          "Undo",
          () =>
            plan(
              t("restoreConflict"),
              { kind: "unresolve", path },
              t("overwriteCurrentResolution") + " " + path,
            ),
        ]);
    }
    if (range?.mode === "commit" && range.hash === r.head && entries.length > 1) {
      choices.push(
        [t("extractChange") + "…", "GitBranch", () => show({ kind: "split", path })],
        [
          t("dropChange") + "…",
          "Trash2",
          () => plan(t("dropChange"), { kind: "split", path }, t("rewriteLastCommit") + " · " + path),
        ],
      );
    }
    if (mode !== "changes" || hasHistory(f))
      choices.push(
        [t("fileHistory"), "History", () => history(hash ? { name: short(hash), hash } : current, path)],
        [
          t("annotateLines"),
          "List",
          () =>
            show({
              kind: "read",
              title: t("blame") + " " + path,
              query: { kind: "blame", path, hash },
            }),
        ],
      );
    if (hash && f.status !== "D")
      choices.push([
        t("getThisRevision") + "…",
        "Download",
        () => plan(t("getFile"), { kind: "getFile", hash, path }, short(hash) + " → " + path),
      ]);
    if (range?.mode !== "stash")
      choices.push([t("createPatch") + "…", "FileText", () => show({ kind: "export", range, path, staged })]);
    return choices;
  }
  const fileList = (
    <Files
      key={mode}
      files={entries}
      choose={choose}
      selected={path}
      indexed={index}
      busy={!!busy}
      stage={mode === "changes" ? stage : undefined}
      extra={extra}
      checked={selected}
      check={
        manual && mode === "changes"
          ? (p) => check(selected.includes(p) ? selected.filter((x) => x !== p) : [...selected, p])
          : undefined
      }
      openDiff={(f, side) => {
        try {
          panels.open({
            panelId: "file-diff",
            params: diffTarget(r.repo, f.path, side, range),
          });
        } catch (e) {
          choose(f, side);
          report(String(e));
          fail(true);
        }
      }}
    />
  );
  const preview = file ? (
    <View style={fill}>
      <Strip>
        {narrow && <Btn on={() => setPath("")}>{t("back")}</Btn>}
        {blocks.controls}
        {mode === "changes" &&
          (conflicted(file) ? (
            <Btn active on={() => show({ kind: "versions", path })}>
              {t("resolveConflict") + "…"}
            </Btn>
          ) : (
            <>
              {bothSides && (
                <>
                  <Btn active={!index} on={() => setIndex(false)}>{t("unstaged")}</Btn>
                  <Btn active={index} on={() => setIndex(true)}>{t("staged")}</Btn>
                </>
              )}
              <Btn disabled={!!busy} on={() => stage(file, !index)}>
                {t(stageAction(file, index))}
              </Btn>
              {!index && patch.data && /^[ MAD][MD]$/.test(file.status) && (
                <Btn
                  danger
                  on={() =>
                    plan(
                      t("discardUnstagedChanges"),
                      { kind: "restore", path, version: patch.data!.version },
                      path + "\n" + t("discardWarning"),
                    )
                  }
                >
                  {t("rollback") + "…"}
                </Btn>
              )}
              {hasThreeVersions(file) && (
                <Btn on={() => show({ kind: "versions", path })}>{t("compareThreeVersions")}</Btn>
              )}
            </>
          ))}
        {mode === "compare" && (
          <Label>
            {a?.name} → {local ? t("local") : b?.name}
          </Label>
        )}
        {(mode !== "changes" || hasHistory(file)) && (
          <Btn on={() => history(current, path)}>{t("history")}</Btn>
        )}
      </Strip>
      {patch.data ? (
        <Diff
          key={path + index + JSON.stringify(range)}
          text={patch.data.text}
          path={path}
          narrow={narrow}
          indexed={index}
          arrows={blocks.arrows(path, patch.data, index, range)}
          apply={
            mode === "changes" && file.status[index ? 0 : 1] === "M" && !conflicted(file) && !busy
              ? (lines, rollback) => {
                  const op: Operation = {
                    kind: "lines",
                    path,
                    version: patch.data!.version,
                    lines,
                    mode: rollback ? "rollback" : index ? "unstage" : "stage",
                  };
                  if (rollback)
                    plan(
                      t("discardSelectedLines"),
                      op,
                      path + " " + t("discard") + " " + lines.length + " " + t("changedLines"),
                    );
                  else run(index ? t("unstage") : t("stage"), op);
                }
              : undefined
          }
        />
      ) : (
        <Note>{patch.error ? t("cannotLoadDiff") : t("loadingDiff") + "…"}</Note>
      )}
    </View>
  ) : (
    <View style={{ ...fill, justifyContent: "center", alignItems: "center" }}>
      <Note>
        {files.isFetching
          ? t("loading") + "…"
          : entries.length
            ? t("selectAFileToSee")
            : mode === "changes"
              ? t("workingTreeClean")
              : t("noFileDifferences")}
      </Note>
      {mode === "changes" && !entries.length && (
        <Btn icon="History" on={() => history()}>
          {t("viewCommits")}
        </Btn>
      )}
    </View>
  );
  const compareLabel = (x?: Choice) => (x ? x.name + "  " + x.hash.slice(0, 7) : t("selectBranch"));
  const focus = narrow && !!file;
  const canBrowse = mode === "changes" || !!range;
  const selectedLine = commit
    ? log.data
        ?.split("\n")
        .find((l) => l.includes("\x1f" + commit + "\x1f"))
        ?.split("\x1f")
    : undefined;
  const logView = (
    <View style={fill}>
      <Strip>
        {wide && (
          <Btn icon="PanelLeft" active={sidebar} on={() => side(!sidebar)}>
            {t("branch")}
          </Btn>
        )}
        <Btn icon="GitBranch" on={() => show({ kind: "refs", target: "log" })}>
          {tip?.name ?? t("allBranches")} ▾
        </Btn>
        <Btn icon="Filter" active={!!Object.keys(filters).length} on={() => edit(filters)}>
          {t("filters")}
          {filters.path ? " · " + filters.path : ""}
        </Btn>
        <Btn on={() => history()}>{t("all")}</Btn>
        <Btn
          on={() =>
            show({
              kind: "command",
              text:
                "git --literal-pathspecs " +
                logArgs(limit, tip?.hash, undefined, filters)
                  .map((x) => "'" + x.replaceAll("'", "'\\''") + "'")
                  .join(" "),
            })
          }
        >
          {t("showCommand")}
        </Btn>
        {commit && (
          <>
            <Btn icon="Ellipsis" on={() => show({ kind: "commit", hash: commit })}>
              {t("commitActions")}
            </Btn>
            <Btn
              active={pin === commit}
              on={() => {
                if (pin && pin !== commit) {
                  compare({ name: short(pin), hash: pin }, { name: short(commit), hash: commit });
                  setPin(undefined);
                } else setPin(pin ? undefined : commit);
              }}
            >
              {pin && pin !== commit
                ? t("with") + " " + short(pin) + " " + t("compare")
                : pin
                  ? t("deselect")
                  : t("setComparisonBase")}
            </Btn>
            <Btn on={() => plan("Cherry-pick", { kind: "pick", hash: commit }, commit + " → " + r.current)}>
              Cherry-pick
            </Btn>
            <Btn on={() => plan("Revert", { kind: "revert", hash: commit }, commit)}>Revert</Btn>
          </>
        )}
      </Strip>
      <View style={{ ...fill, flexDirection: "row" }}>
        {wide && sidebar && <BranchList desk={d} target="log" side />}
        <Log
          raw={log.data ?? ""}
          hash={commit}
          select={(id) => {
            select(id);
            setPath("");
            setIndex(false);
          }}
          menu={(hash) => show({ kind: "commit", hash })}
          limit={limit}
          more={() => more(Math.min(limit + 150, 100000))}
        />
      </View>
      {selectedLine && (
        <Bar>
          <Label code color={c.accent}>
            {short(selectedLine[1])}
          </Label>
          <Label grow>
            {selectedLine[5]} · {selectedLine[3]} · {selectedLine[2]}
          </Label>
          <Btn on={() => show({ kind: "commit", hash: commit! })}>{t("details") + "…"}</Btn>
        </Bar>
      )}
    </View>
  );
  const shortcuts = useActionScope("desk", { active: !popup && !confirm && !draft && !busy });
  useActionHandler("branches", () => show({ kind: "refs", target: "branch" }), { scope: shortcuts });
  useActionHandler("push", () => show({ kind: "push" }), { scope: shortcuts });
  useActionHandler("update", () => show({ kind: "pull" }), { scope: shortcuts });
  useActionHandler("log", () => switchMode("log"), { scope: shortcuts });
  useActionHandler("changes", () => switchMode("changes", true), { scope: shortcuts });
  const confirmation = () => {
    if (confirm)
      return (
        <Dialog
          title={confirm.title + " · " + r.name + " / " + confirm.current}
          close={() => ask(undefined)}
          actions={
            <>
              <Btn on={() => ask(undefined)}>{t("cancel")}</Btn>
              <Btn
                active
                danger={[
                  "restore",
                  "reset",
                  "drop",
                  "clear",
                  "delete",
                  "remoteDelete",
                  "abort",
                  "lines",
                  "worktreeRemove",
                ].includes(confirm.op.kind)}
                disabled={!!busy}
                on={() => void execute(confirm)}
              >
                {t("confirm")}
                {confirm.title}
              </Btn>
            </>
          }
        >
          <Note>{confirm.details}</Note>
        </Dialog>
      );
    return null;
  };
  const dialogs = () => {
    if (draft)
      return (
        <Dialog
          title={t("filterFullHistory")}
          close={() => edit(undefined)}
          actions={
            <>
              <Btn on={() => edit({})}>{t("reset")}</Btn>
              <Btn
                active
                on={() => {
                  filter(Object.fromEntries(Object.entries(draft).filter(([, v]) => !!v)));
                  edit(undefined);
                  select(undefined);
                  setPath("");
                  more(150);
                }}
              >
                {t("apply")}
              </Btn>
            </>
          }
        >
          {(["text", "author", "path", "since", "until"] as const).map((key, i) => (
            <Field
              key={key}
              value={draft[key] ?? ""}
              set={(v) => edit({ ...draft, [key]: v })}
              hint={
                [
                  t("commitMessage"),
                  t("authorOrEmail"),
                  t("fileOrDirectory"),
                  t("sinceYyyyMmDd"),
                  t("untilYyyyMmDd"),
                ][i]
              }
            />
          ))}
          <Bar wrap>
            <Btn active={draft.firstParent} on={() => edit({ ...draft, firstParent: !draft.firstParent })}>
              {t("firstParentOnly")}
            </Btn>
            <Btn active={draft.noMerges} on={() => edit({ ...draft, noMerges: !draft.noMerges })}>
              {t("hideMerges")}
            </Btn>
          </Bar>
        </Dialog>
      );
    if (!popup) return null;
    const p = popup;
    switch (p.kind) {
      case "split":
        return <Split d={d} path={p.path} />;
      case "command":
        return (
          <Dialog title={t("showCommand")} close={() => show(undefined)}>
            <Label wrap code>
              {p.text}
            </Label>
          </Dialog>
        );
      case "refs":
      case "branch":
      case "new":
        return <BranchDialog key={p.kind} desk={d} p={p} />;
      case "push":
      case "pull":
      case "fetch":
        return <Sync desk={d} p={p} />;
      case "remotes":
      case "worktrees":
        return <Manage desk={d} trees={p.kind === "worktrees"} />;
      case "stash":
        return <StashForm d={d} paths={p.paths} />;
      case "commit":
        return <CommitMenu d={d} hash={p.hash} />;
      case "rewrite":
        return <Rewrite d={d} hash={p.hash} />;
      case "patch":
        return <PatchForm d={d} />;
      case "tools":
        return (
          <Dialog title={"Git · " + r.name} close={() => show(undefined)}>
            <MenuRow title={t("manageRemotes") + "…"} icon="Globe" on={() => show({ kind: "remotes" })} />
            <MenuRow title={t("fetchOptions") + "…"} icon="Download" on={() => show({ kind: "fetch" })} />
            <MenuRow title={t("worktrees") + "…"} icon="FolderTree" on={() => show({ kind: "worktrees" })} />
            <MenuRow title={t("reflog") + "…"} icon="History" on={() => show({ kind: "reflog" })} />
            {current && (
              <MenuRow
                title={t("browseCurrentRevision") + "…"}
                icon="Files"
                on={() => show({ kind: "tree", hash: current.hash })}
              />
            )}
            <MenuRow title={t("showIgnoredFiles") + "…"} icon="EyeOff" on={() => show({ kind: "ignored" })} />
            <MenuRow
              title={t("localExcludes") + "…"}
              on={() =>
                show({
                  kind: "read",
                  title: "info/exclude",
                  query: { kind: "exclude" },
                })
              }
            />
            <MenuRow title={t("createWorkingTreePatch") + "…"} on={() => show({ kind: "export" })} />
            <MenuRow title={t("createStagedPatch") + "…"} on={() => show({ kind: "export", staged: true })} />
            <MenuRow title={t("applyPatch") + "…"} on={() => show({ kind: "patch" })} />
          </Dialog>
        );
      default:
        return <Reader d={d} p={p} />;
    }
  };
  return (
    <View style={fill}>
      <Strip>
        <Btn icon="GitBranch" on={() => show({ kind: "refs", target: "branch" })}>
          {r.current} ▾
        </Btn>
        <Btn icon="Download" disabled={!!busy} on={() => run("Fetch", { kind: "fetch" })}>
          {(locale === "zh-CN" ? "Fetch" : t("fetch")) + (busy === "Fetch" ? "…" : "")}
        </Btn>
        <Btn icon="ArrowDownLeft" disabled={!!busy} on={() => show({ kind: "pull" })}>
          {locale === "zh-CN" ? "Pull" : t("pull")}
        </Btn>
        <Btn icon="ArrowUpRight" disabled={!!busy} on={() => show({ kind: "push" })}>
          {locale === "zh-CN" ? "Push" : t("push")}
        </Btn>
        <Btn icon="Ellipsis" on={() => show({ kind: "tools" })}>
          {t("more")}
        </Btn>
      </Strip>
      <Strip>
        {tabs.map((m) => (
          <Tab key={m} active={mode === m} on={() => switchMode(m)}>
            {m === "changes"
              ? t("changes") + " " + r.files.length
              : m === "stash"
                ? t("stash") + " " + (refs.data?.stashes.length ?? 0)
                : t(m)}
          </Tab>
        ))}
      </Strip>
      {r.operation && (
        <Bar wrap>
          <Label grow>
            {r.operation}
            {" " + t("inProgress")}
          </Label>
          <Btn
            disabled={!!busy || r.files.some(conflicted)}
            on={() => run(t("continue"), { kind: "continue", operation: r.operation! })}
          >
            {t("continue")}
          </Btn>
          {r.operation !== "merge" && (
            <Btn
              on={() =>
                plan(t("skip"), { kind: "skip", operation: r.operation! }, t("discardThisCommitSChanges"))
              }
            >
              {t("skip") + "…"}
            </Btn>
          )}
          <Btn
            danger
            on={() =>
              plan(
                t("abort"),
                { kind: "abort", operation: r.operation! },
                t("discardChangesMadeDuringConflict"),
              )
            }
          >
            {t("abort") + "…"}
          </Btn>
        </Bar>
      )}
      {err && <Note error>{err.message}</Note>}
      {mode === "console" && (
        <View style={fill}>
          <Bar>
            <Label grow>{t("thisSession")}</Label>
            <Btn on={() => record([])}>{t("clear")}</Btn>
          </Bar>
          <ScrollView style={fill}>
            {!journal.length && <Note>{t("noGitActionsYet")}</Note>}
            {journal.map((x, i) => (
              <Note key={i}>{x}</Note>
            ))}
          </ScrollView>
        </View>
      )}
      {mode === "compare" && !focus && (
        <>
          <Strip>
            <Btn icon="GitBranch" on={() => show({ kind: "refs", target: "left" })}>
              {compareLabel(a)} ▾
            </Btn>
            <Btn
              disabled={!b}
              on={() => {
                setLeft(b);
                setRight(a);
                setPath("");
                direct(undefined);
              }}
            >
              ⇄
            </Btn>
            <Btn icon="GitBranch" on={() => show({ kind: "refs", target: "right" })}>
              {local ? t("localWorktree") : compareLabel(b)} ▾
            </Btn>
          </Strip>
          <Strip>
            <Tab
              active={!local && !fork}
              on={() => {
                working(false);
                setFork(false);
                setPath("");
              }}
            >
              {t("compareTips")}
            </Tab>
            <Tab
              active={!local && fork}
              on={() => {
                working(false);
                setFork(true);
                setPath("");
              }}
            >
              {t("fromMergeBase")}
            </Tab>
            <Tab
              active={local}
              on={() => {
                working(true);
                setPath("");
                direct(undefined);
              }}
            >
              {t("localWorktree")}
            </Tab>
          </Strip>
          {range?.mode === "compare" && (
            <Strip>
              <Btn active={!direction} on={() => direct(undefined)}>
                {t("changedFiles")}
              </Btn>
              <Btn active={direction === "left"} on={() => direct("left")}>
                {t("leftOnly")}
              </Btn>
              <Btn active={direction === "right"} on={() => direct("right")}>
                {t("rightOnly")}
              </Btn>
            </Strip>
          )}
          {direction && range && (
            <Log
              raw={only.data ?? ""}
              select={(id) => {
                history(direction === "left" ? a : b);
                select(id);
              }}
              limit={limit}
              more={() => more(Math.min(100000, limit + 150))}
            />
          )}
          {!range && (
            <View style={{ ...fill, maxWidth: 560 }}>
              <Note>{t("compareHint")}</Note>
              {current && (
                <Btn icon="GitCompare" on={() => compare(current, undefined, true)}>
                  {t("compareWithLocalWorktree")}
                </Btn>
              )}
              <BranchList desk={d} target="right" />
            </View>
          )}
        </>
      )}
      {!file && blocks.controls && <Strip>{blocks.controls}</Strip>}
      {mode === "log" && !focus && (
        <View style={{ ...fill, flex: commit ? 1 : 3, minHeight: 135 }}>{logView}</View>
      )}
      <View
        style={{
          ...fill,
          flex: mode === "console" || (!canBrowse && mode !== "stash") || direction ? 0 : 1.5,
          flexDirection: wide ? "row" : "column",
          display: mode === "console" || (!canBrowse && mode !== "stash") || direction ? "none" : "flex",
        }}
      >
        {mode === "stash" && !focus && (
          <View style={wide ? { width: 280 } : { ...fill, minHeight: 155 }}>
            <StashList
              d={d}
              selected={selectedStash?.hash}
              select={(hash) => {
                setStash(hash);
                setPath("");
              }}
            />
          </View>
        )}
        {!direction && canBrowse && (
          <View style={{ ...fill, flexDirection: "row" }}>
            {!focus && (
              <View
                style={{
                  width: narrow ? "100%" : wide ? 335 : 298,
                  borderRightWidth: 1,
                  borderColor: c.border,
                }}
              >
                {fileList}
                {mode === "changes" && (
                  <CommitBox
                    key={serial}
                    msg={message}
                    write={write}
                    amend={amend}
                    set={setAmend}
                    d={d}
                    selected={selected}
                    choose={check}
                    manual={manual}
                    toggle={() => toggle(!manual)}
                    busy={!!busy}
                  />
                )}
              </View>
            )}
            {(!narrow || file) && preview}
          </View>
        )}
      </View>
      {blocks.bar}
      {(!!notice || !!running) && (
        <Bar>
          <Label grow color={failure ? c.statusDanger : c.foregroundMuted}>
            {running ? running + " " + t("running") + "…" : notice}
          </Label>
          <Btn on={() => switchMode("console")}>{t("details")}</Btn>
          <Btn on={() => report("")}>×</Btn>
        </Bar>
      )}
      {dialogs()}
      {confirmation()}
    </View>
  );
}
