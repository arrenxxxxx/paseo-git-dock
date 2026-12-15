import { Menu, MenuButton, openAt, type Anchor } from "./Menu";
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
import { ScrollView, FlatList, Icon } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { View, Text, Pressable, Platform } from "react-native";
import { z } from "zod";
import * as api from "../shared/api";
import type { Repo, Branch, Operation, Range, Entry } from "../shared/api";
import { BranchList, BranchDialog } from "./Branches";
import { CommitBox, StashForm, StashList } from "./Changes";
import { Init, Sync, Manage } from "./Sync";
import { Split, CommitMenu, Reader, Rewrite, PatchForm } from "./Revision";
import { short, type Choice, type DockActions, type Popup } from "./actions";
import {
  Dialog,
  MenuRow,
  Tab,
  Badge,
  sans,
  Theme,
  Label,
  Bar,
  Btn,
  Strip,
  Field,
  Note,
  FloatingStatus,
  useColors,
  fill,
} from "./ui";
import { conflicted, hasHistory, hasThreeVersions, staged, stageAction } from "./file-tree";
import { Files } from "./Files";
import { ScanButton, useRepositories } from "./Repositories";
import { diffTarget } from "./DiffTab";
import { Diff } from "./Diff";
import { DiffColorsDialog } from "./DiffColors";
import { useBlockActions } from "./BlockActions";
import { Log } from "./Log";
import { LogSplit } from "./LogSplit";
import { useDockTheme } from "./theme";
import { BranchAccent, Tracking } from "./BranchAccent";

const tabSchema = z.object({ repo: z.string() });
export function Dock({ workspaceId, theme: host, tab, layout }: PluginWorkspacePanelProps) {
  const theme = useDockTheme(host);
  const c = theme.colors;
  const { t, locale } = useLabels();

  const [saved, save] = useTabState(tab, tabSchema, { repo: "" });
  const [picked, pick] = useState<string>();
  const [size, width] = useState(0);
  const [picker, setPicker] = useState<Anchor>();
  const repoButton = useRef<View>(null);
  const openPicker = () => openAt(repoButton.current, setPicker);
  const [init, create] = useState(false);
  const [revision, bump] = useState(0);
  const { list, settings, depth } = useRepositories(workspaceId);
  const rows = list.data ?? [],
    id = picked ?? saved.repo;
  const active = rows.find((r) => r.repo === id) ?? rows[0];
  const pickerOpen = rows.length > 0 && !!picker;
  useEffect(() => {
    if (active && active.repo !== id && !list.isFetching) pick(active.repo);
  }, [id, active, list.isFetching]);
  const narrow = layout.compact || (size > 0 && size < 760);
  const refresh = () => {
    bump((n) => n + 1);
    void list.refetch();
  };
  const header = (branch?: ReactNode, actions?: ReactNode) => (
    <View
      style={{
        height: narrow ? 48 : 86,
        backgroundColor: c.surface1,
        ...(Platform.OS === "web" && {
          backgroundImage: `linear-gradient(110deg, ${c.statusSuccess}0A, ${c.violet}11 54%, ${c.link}06)`,
        }),
        borderBottomWidth: 1,
        borderColor: c.border,
      }}
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ flexGrow: 1, alignItems: "center", gap: 10, paddingHorizontal: 12 }}
      >
        <View style={{ flexDirection: narrow ? "row" : "column", alignItems: "flex-start", gap: 3 }}>
          <Pressable
            accessibilityRole="button"
            ref={repoButton}
            collapsable={false}
            accessibilityState={{ expanded: pickerOpen }}
            disabled={!rows.length}
            onPress={openPicker}
            style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 9,
              paddingHorizontal: 5,
              minHeight: narrow ? 32 : 41,
              borderRadius: 10,
              backgroundColor: pickerOpen || pressed || hovered ? c.surface2 : undefined,
            })}
          >
            {!narrow && (
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 11,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: "#64D7C2",
                  ...(Platform.OS === "web" && {
                    backgroundImage: "linear-gradient(135deg,#74F3CD,#65B7D7 65%,#9985E9)",
                  }),
                }}
              >
                <Icon name="GitBranch" size={22} color="#133441" />
              </View>
            )}
            <View style={{ maxWidth: narrow ? 125 : 245 }}>
              {!narrow && (
                <Text
                  style={{
                    color: c.foregroundMuted,
                    fontFamily: sans,
                    fontSize: 10,
                    letterSpacing: 1.8,
                    fontWeight: "600",
                    textTransform: "uppercase",
                  }}
                >
                  Git Dock
                </Text>
              )}
              <Label bold title={!narrow}>
                {active?.name ?? t("selectRepository")}
              </Label>
            </View>
            {rows.length > 1 && <Badge color={c.foregroundMuted}>{rows.length}</Badge>}
            <Icon name={pickerOpen ? "ChevronUp" : "ChevronDown"} size={14} color={c.foregroundMuted} />
          </Pressable>
          {branch}
        </View>
        {narrow ? <View style={{ flexGrow: 1 }} /> : <BranchAccent />}
        <View style={{ flexDirection: narrow ? "row" : "column", alignItems: "flex-end", gap: 4 }}>
          {actions && <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>{actions}</View>}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <ScanButton workspaceId={workspaceId} settings={settings} depth={depth} />
            <Btn
              icon="Plus"
              on={() => {
                setPicker(undefined);
                create(true);
              }}
            >
              {t("repository")}
            </Btn>
            <Btn
              icon="RefreshCw"
              on={() => {
                setPicker(undefined);
                refresh();
              }}
              disabled={list.isFetching}
            >
              {t("refresh")}
            </Btn>
          </View>
        </View>
      </ScrollView>
    </View>
  );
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
        <View style={fill}>
          {(!active || active.error) && header()}
          {list.error && <Note error>{list.error.message}</Note>}
          {!list.isPending && !rows.length && <Note>{t("noRepo")}</Note>}
          {active &&
            (active.error ? (
              <Note error>{active.error}</Note>
            ) : (
              <Workspace
                key={workspaceId + ":" + active.repo}
                {...{ workspaceId, repo: active, revision, refresh, narrow, header }}
                wide={!narrow && size >= 1050}
                openTree={(path) => {
                  const child = rows.find((x) => x.repo === path);
                  if (child) {
                    pick(child.repo);
                    save({ repo: child.repo });
                  } else openPicker();
                }}
              />
            ))}
          {pickerOpen && picker && (
            <RepositoryPicker
              anchor={picker}
              rows={rows}
              active={active}
              close={() => setPicker(undefined)}
              select={(repo) => {
                pick(repo);
                save({ repo });
                setPicker(undefined);
              }}
            />
          )}
        </View>
      </View>
    </Theme.Provider>
  );
}

function RepositoryPicker({
  anchor,
  rows,
  active,
  close,
  select,
}: {
  anchor: Anchor;
  rows: Repo[];
  active?: Repo;
  close: () => void;
  select: (repo: string) => void;
}) {
  const { t } = useLabels();
  const c = useColors();
  const [filter, set] = useState("");
  const query = filter.trim().toLowerCase();
  const matches = rows.filter((r) => (r.name + " " + r.current).toLowerCase().includes(query));
  return (
    <Menu
      anchor={anchor}
      label={t("selectRepository")}
      close={close}
      width={620}
      height={54 + 38 * Math.min(10, rows.length)}
      list
    >
      <Field
        value={filter}
        set={set}
        hint={t("searchRepositoriesOrBranches")}
        autoFocus={Platform.OS === "web"}
        onEscape={close}
      />
      <FlatList
        data={matches}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(r) => r.repo}
        ListEmptyComponent={<Note>{t("noMatches")}</Note>}
        renderItem={({ item: r }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: r === active }}
            onPress={() => select(r.repo)}
            style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
              flexDirection: "row",
              alignItems: "center",
              height: 38,
              paddingHorizontal: 10,
              gap: 8,
              borderLeftWidth: 3,
              borderColor: r === active ? c.accent : "transparent",
              backgroundColor: pressed || hovered || r === active ? c.surface2 : undefined,
            })}
          >
            <Label grow bold>
              {r.name}
            </Label>
            <Label grow color={c.foregroundMuted}>
              {r.current}
            </Label>
            <Label color={r.error ? c.statusDanger : c.statusSuccess}>
              {r.error ? "!" : t("filesCount") + " " + r.files.length}
            </Label>
          </Pressable>
        )}
      />
    </Menu>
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
  header: (branch: ReactNode, actions: ReactNode) => ReactNode;
  openTree: (path: string) => void;
};
const initial = "(initial)";
const tabs = [
  ["changes", "Layers", "link"],
  ["log", "History", "violet"],
  ["compare", "GitCompare", "statusSuccess"],
  ["stash", "Archive", "statusWarning"],
  ["console", "Terminal", "statusDanger"],
] as const;
function Workspace({ workspaceId, repo: r, revision, refresh, narrow, wide, header, openTree }: Props) {
  const { t, feedback, locale } = useLabels();

  const c = useColors(),
    scope = { workspaceId, repo: r.repo };
  const panels = useWorkspaceLayout(workspaceId);
  const branchButton = useRef<View>(null);
  const key = ["git-dock-data", workspaceId, r.repo, revision, r.head];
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
    [logChoice, setTip] = useState<Choice>(),
    [commit, select] = useState<string>(),
    [pin, setPin] = useState<string>(),
    [limit, more] = useState(150);
  const [filters, filter] = useState<api.Filters>({}),
    [draft, edit] = useState<api.Filters>(),
    [sidebar, side] = useState(true);
  // Start with a tracked change on desktop. Never preview an untracked file automatically.
  const [path, setPath] = useState(() => {
      if (narrow) return "";
      const first = r.files.find((f) => !conflicted(f) && f.status[1] === "M") ?? r.files.find(staged);
      return first?.path ?? "";
    }),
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
    inspect = useRpc(api.inspect),
    send = useRpc(api.run);
  const refs = useQuery({
    queryKey: [...key, "refs"],
    queryFn: () => readRefs(scope),
    retry: false,
  });
  const branches = refs.data?.branches ?? [];
  const tip = logChoice?.ref ? branches.find((b) => b.ref === logChoice.ref) ?? logChoice : logChoice;
  const current = r.head === initial ? undefined : { name: r.current, hash: r.head, ref: "refs/heads/" + r.current };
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
    if (popup?.kind === "refs" || popup?.kind === "branch" || popup?.kind === "commit") show(undefined);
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
      if (String(e).includes("[git-dock:committedPushFailed]")) {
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
    if (target === "branch" && popup?.kind === "refs")
      return show({ kind: "branch", branch: x, anchor: popup.anchor });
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
  const d: DockActions = {
    logTip: tip,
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
  async function rollback(paths: string[], folder = "") {
    if (busy) return;
    const title = t("discardUnstagedChanges");
    lock(title);
    try {
      const version = await inspect({ ...scope, query: { kind: "restoreVersion", paths } });
      const details = folder
        ? [folder, t("filesCount") + " " + paths.length, t("discardWarning"), "", ...paths.map((p) => p.slice(folder.length))]
        : [paths[0], t("discardWarning")];
      plan(title, { kind: "restorePaths", paths, version }, details.join("\n"));
    } catch (e) {
      fail(true);
      report(feedback(String(e)));
    } finally {
      lock("");
    }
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
        if (!staged && api.canRestore(f))
          choices.push([t("rollback") + "…", "Undo", () => void rollback([path])]);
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
      rollback={mode === "changes" ? rollback : undefined}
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
  const fileActions = file && (
    <>
      {narrow && <Btn on={() => setPath("")}>{t("back")}</Btn>}
      {mode === "changes" &&
        (conflicted(file) ? (
          <Btn active on={() => show({ kind: "versions", path })}>
            {t("resolveConflict") + "…"}
          </Btn>
        ) : (
          <>
            {bothSides && (
              <>
                <Btn active={!index} on={() => setIndex(false)}>
                  {t("unstaged")}
                </Btn>
                <Btn active={index} on={() => setIndex(true)}>
                  {t("staged")}
                </Btn>
              </>
            )}
            <Btn
              icon={index ? "Minus" : "Plus"}
              color={c.statusSuccess}
              disabled={!!busy}
              on={() => stage(file, !index)}
            >
              {t(stageAction(file, index))}
            </Btn>
            {!index && patch.data && api.canRestore(file) && (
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
        <Btn icon="History" on={() => history(current, path)}>
          {t("history")}
        </Btn>
      )}
      {blocks.controls}
    </>
  );
  const preview = file ? (
    <View style={fill}>
      {patch.data ? (
        <Diff
          key={path + index + JSON.stringify(range)}
          text={patch.data.text}
          controls={fileActions}
          status={
            mode === "changes" ? (conflicted(file) ? "conflict" : index ? "staged" : "unstaged") : undefined
          }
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
        <>
          <Strip>{fileActions}</Strip>
          <Note>{patch.error ? t("cannotLoadDiff") : t("loadingDiff") + "…"}</Note>
        </>
      )}
    </View>
  ) : (
    <View style={{ ...fill, justifyContent: "center", alignItems: "center" }}>
      <Icon
        name={mode === "changes" && !entries.length ? "CircleCheck" : "GitCompare"}
        size={34}
        color={mode === "changes" && !entries.length ? c.statusSuccess : c.foregroundMuted}
      />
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
        <MenuButton icon="GitBranch" on={(anchor) => show({ kind: "refs", anchor, target: "log" })}>
          {tip?.name ?? t("allBranches")} ▾
        </MenuButton>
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
            <MenuButton icon="Ellipsis" on={(anchor) => show({ kind: "commit", hash: commit, anchor })}>
              {t("commitActions")} ▾
            </MenuButton>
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
        {wide && sidebar && <BranchList dock={d} target="log" side />}
        <Log
          raw={log.data ?? ""}
          hash={commit}
          select={(id) => {
            select(id);
            setPath("");
            setIndex(false);
          }}
          menu={(hash, anchor) => show({ kind: "commit", hash, anchor })}
          limit={limit}
          more={() => more(Math.min(limit + 150, 100000))}
        />
      </View>
    </View>
  );
  const commitTitle = commit && (
    <>
      <Label code color={c.link}>{short(commit)}</Label>
      <Label grow>
        {selectedLine && selectedLine[5] + " · " + selectedLine[3] + " · " + selectedLine[2]}
      </Label>
      <MenuButton on={(anchor) => show({ kind: "commit", hash: commit, anchor })}>
        {t("details")} ▾
      </MenuButton>
    </>
  );
  const shortcuts = useActionScope("dock", { active: !popup && !confirm && !draft && !busy });
  const openBranches = () =>
    openAt(branchButton.current, (anchor) => show({ kind: "refs", target: "branch", anchor }));
  useActionHandler("branches", openBranches, { scope: shortcuts });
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
                  "restorePaths",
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
        return <BranchDialog key={p.kind} dock={d} p={p} />;
      case "push":
      case "pull":
      case "fetch":
        return <Sync dock={d} p={p} />;
      case "remotes":
      case "worktrees":
        return <Manage dock={d} trees={p.kind === "worktrees"} />;
      case "stash":
        return <StashForm d={d} paths={p.paths} />;
      case "commit":
        return <CommitMenu d={d} hash={p.hash} anchor={p.anchor} />;
      case "rewrite":
        return <Rewrite d={d} hash={p.hash} />;
      case "patch":
        return <PatchForm d={d} />;
      case "diffColors":
        return <DiffColorsDialog close={() => show(undefined)} />;
      case "tools":
        return (
          <Menu anchor={p.anchor} label={t("more")} width={330} close={() => show(undefined)}>
            <MenuRow title={t("diffColors") + "…"} icon="Palette" on={() => show({ kind: "diffColors" })} />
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
          </Menu>
        );
      default:
        return <Reader d={d} p={p} />;
    }
  };
  const browser = (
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
                backgroundColor: c.surface1,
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
  );
  return (
    <View style={fill}>
      {header(
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Pressable
            accessibilityRole="button"
            ref={branchButton}
            collapsable={false}
            onPress={openBranches}
            style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              height: 32,
              paddingHorizontal: 8,
              borderRadius: 9,
              borderWidth: 1,
              borderColor: c.violet + "33",
              backgroundColor: c.violet + (pressed || hovered ? "29" : "13"),
            })}
          >
            <Icon name="GitBranch" size={15} color={c.violet} />
            <View style={{ maxWidth: narrow ? 130 : 212 }}>
              <Label code bold color={c.violet}>
                {r.current}
              </Label>
            </View>
            <Icon name="ChevronDown" size={13} color={c.violet} />
          </Pressable>
          <Tracking key={r.tracking} value={r.tracking} />
        </View>,
        <>
          <Btn icon="Download" disabled={!!busy} on={() => run("Fetch", { kind: "fetch" })}>
            {locale === "zh-CN" ? "Fetch" : t("fetch")}
          </Btn>
          <Btn color={c.link} icon="ArrowDownLeft" disabled={!!busy} on={() => show({ kind: "pull" })}>
            {locale === "zh-CN" ? "Pull" : t("pull")}
          </Btn>
          <Btn
            color={c.statusSuccess}
            icon="ArrowUpRight"
            disabled={!!busy}
            on={() => show({ kind: "push" })}
          >
            {locale === "zh-CN" ? "Push" : t("push")}
          </Btn>
          <MenuButton icon="Ellipsis" on={(anchor) => show({ kind: "tools", anchor })}>
            {t("more")} ▾
          </MenuButton>
        </>,
      )}
      <Strip>
        {tabs.map(([m, icon, tone]) => (
          <Tab
            key={m}
            active={mode === m}
            on={() => switchMode(m)}
            icon={icon}
            color={c[tone]}
            count={m === "changes" ? r.files.length : m === "stash" ? refs.data?.stashes.length : undefined}
          >
            {t(m)}
          </Tab>
        ))}
        {!file && blocks.controls}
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
            <MenuButton icon="GitBranch" on={(anchor) => show({ kind: "refs", anchor, target: "left" })}>
              {compareLabel(a)} ▾
            </MenuButton>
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
            <MenuButton icon="GitBranch" on={(anchor) => show({ kind: "refs", anchor, target: "right" })}>
              {local ? t("localWorktree") : compareLabel(b)} ▾
            </MenuButton>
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
              <BranchList dock={d} target="right" />
            </View>
          )}
        </>
      )}
      {mode === "log" ? (
        <LogSplit
          log={!focus && logView}
          title={commitTitle}
          close={() => {
            select(undefined);
            setPath("");
            setIndex(false);
          }}
        >
          {browser}
        </LogSplit>
      ) : (
        browser
      )}
      <FloatingStatus>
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
      </FloatingStatus>
      {dialogs()}
      {confirmation()}
    </View>
  );
}
