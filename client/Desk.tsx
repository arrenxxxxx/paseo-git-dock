import type { PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { useRpc, useTabState, useWorkspaceLayout } from "@getpaseo/plugin/client";
import { ScrollView, FlatList } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { View, Pressable } from "react-native";
import { z } from "zod";
import * as api from "../shared/api";
import type { Repo, Branch, Operation, Range, Entry } from "../shared/api";
import { Theme, Label, Bar, Btn, Strip, Field, Note, useColors, fill } from "./ui";
import { conflicted, staged, stageAction } from "./file-tree";
import { Files } from "./Files";
import { diffTarget } from "./DiffTab";
import { Diff } from "./Diff";
import { Log } from "./Log";

const tabSchema = z.object({ repo: z.string() });
export function Desk({ workspaceId, theme, tab, layout }: PluginWorkspacePanelProps) {
  const [saved, save] = useTabState(tab, tabSchema, { repo: "" });
  const [picked, pick] = useState<string>();
  const [size, width] = useState(0);
  const [show, toggle] = useState(false);
  const [filter, set] = useState("");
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
        style={{ ...fill, backgroundColor: theme.colors.surface0 }}
      >
        <Bar>
          <Btn icon="Layers" wide active={show} on={() => toggle(!show)}>
            {active?.name ?? "选择仓库"} · {rows.length} repos
          </Btn>
          {active && !narrow && (
            <Label grow color={theme.colors.foregroundMuted}>
              {active.current} {active.tracking}
            </Label>
          )}
          <Btn icon="RefreshCw" on={refresh} disabled={list.isFetching}>
            {list.isFetching ? "扫描中…" : "刷新"}
          </Btn>
        </Bar>
        {list.error && <Note error>{list.error.message}</Note>}
        {!list.isPending && !rows.length && <Note>未发现仓库。打开 Git 根目录或包含多个仓库的父目录。</Note>}
        {(show || !active) && rows.length > 0 && (
          <View style={{ maxHeight: "55%", backgroundColor: theme.colors.surface1 }}>
            <Field value={filter} set={set} hint="搜索仓库或当前分支" />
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
                    {r.error ? "!" : r.files.length + " files"}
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
            />
          ))}
      </View>
    </Theme.Provider>
  );
}

type Mode = "变更" | "日志" | "比较" | "分支";
type Choice = { name: string; hash: string };
type Picker = "left" | "right" | "log" | "branch";
type Confirm = { title: string; op: Operation; details: string; head: string; current: string };
function Workspace({
  workspaceId,
  repo: r,
  revision,
  refresh,
  narrow,
}: {
  workspaceId: string;
  repo: Repo;
  revision: number;
  refresh: () => void;
  narrow: boolean;
}) {
  const c = useColors(),
    scope = { workspaceId, repo: r.repo };
  const panels = useWorkspaceLayout(workspaceId);
  const key = ["git-desk-data", workspaceId, r.repo, revision, r.head];
  const [mode, modeTo] = useState<Mode>("变更"),
    [picker, open] = useState<Picker>(),
    [search, find] = useState("");
  const [left, setLeft] = useState<Choice>(),
    [right, setRight] = useState<Choice>(),
    [fork, setFork] = useState(false);
  const [branch, setBranch] = useState<Branch>(),
    [tip, setTip] = useState<Choice>(),
    [commit, select] = useState<string>(),
    [pin, setPin] = useState<string>(),
    [limit, more] = useState(150);
  const [path, setPath] = useState(""),
    [index, setIndex] = useState(false),
    [name, setName] = useState(""),
    [msg, setMsg] = useState("");
  const [tag, setTag] = useState(""),
    [direction, direct] = useState<"left" | "right">();
  const [confirm, ask] = useState<Confirm>(),
    [busy, lock] = useState(false),
    [notice, report] = useState(""),
    [failure, fail] = useState(false);
  const readRefs = useRpc(api.refs),
    readLog = useRpc(api.log),
    readFiles = useRpc(api.changed),
    readPatch = useRpc(api.patch),
    run = useRpc(api.run);
  const refs = useQuery({ queryKey: [...key, "refs"], queryFn: () => readRefs(scope), retry: false });
  const log = useQuery({
    queryKey: [...key, "log", tip?.hash, limit],
    queryFn: () => readLog({ ...scope, tip: tip?.hash, limit }),
    enabled: mode === "日志",
    retry: false,
  });
  const selectedLine = commit
    ? log.data
        ?.split("\n")
        .find((line) => line.includes("\x1f" + commit + "\x1f"))
        ?.split("\x1f")
    : undefined;
  const current = r.head === "(initial)" ? undefined : { name: r.current, hash: r.head };
  const a = left ?? current,
    b = right ?? current;
  const range: Range | undefined =
    mode === "日志" && commit
      ? { mode: "commit", hash: commit }
      : mode === "比较" && a && b && a.hash !== b.hash
        ? { mode: "compare", left: a.hash, right: b.hash, fork }
        : undefined;
  const only = useQuery({
    queryKey: [...key, "only", a?.hash, b?.hash, direction],
    queryFn: () =>
      readLog({
        ...scope,
        tip: direction === "left" ? a!.hash : b!.hash,
        exclude: direction === "left" ? b!.hash : a!.hash,
        limit: 150,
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
  const entries = mode === "变更" ? r.files : (files.data ?? []);
  const file = entries.find((x) => x.path === path);
  const patch = useQuery({
    queryKey: [...key, "diff", range, path, index],
    queryFn: () => readPatch({ ...scope, range, path, staged: index }),
    enabled: !!file && (!!range || mode === "变更"),
    retry: false,
  });
  const indexed = r.files.filter((f) => staged(f) && !conflicted(f));
  function switchMode(next: Mode) {
    direct(undefined);
    modeTo(next);
    setPath("");
    setIndex(false);
    open(undefined);
    ask(undefined);
    setName("");
  }
  function pick(which: Picker) {
    find("");
    open(which);
  }
  function choose(f: Entry, indexed: boolean) {
    setPath(f.path);
    setIndex(indexed);
  }
  function plan(title: string, op: Operation, details = "") {
    ask({ title, op, details, head: r.head, current: r.current });
  }
  async function execute({ op, head, current, title }: Confirm) {
    if (busy) return;
    lock(true);
    ask(undefined);
    report("");
    fail(false);
    try {
      const result = await run({ ...scope, op, head, current });
      report(result.trim().slice(0, 600) || title + " ✓");
      if (op.kind === "commit") setMsg("");
      if ((op.kind === "stage" || op.kind === "unstage") && op.paths.includes(path))
        setIndex(op.kind === "stage");
      if (!["stage", "unstage", "fetch"].includes(op.kind)) {
        setTag("");
        setBranch(undefined);
        setTip(undefined);
        select(undefined);
        setLeft(undefined);
        setRight(undefined);
        switchMode("变更");
      }
    } catch (e) {
      report(String(e));
      fail(true);
    } finally {
      refresh();
      lock(false);
    }
  }
  function stage(f: Entry, add = !staged(f)) {
    if (conflicted(f)) {
      plan("标记已解决", { kind: "stage", paths: [f.path] }, "请先在编辑器中解决冲突。将暂存 " + f.path);
      return;
    }
    void execute({
      current: r.current,
      head: r.head,
      title: stageAction(f, !add),
      details: "",
      op: { kind: add ? "stage" : "unstage", paths: [f.path] },
    });
  }
  function compare(x: Choice, y: Choice) {
    setLeft(x);
    setRight(y);
    setFork(false);
    switchMode("比较");
  }
  const branches = refs.data?.branches ?? [];
  const options = branches
    .filter((x) => (x.ref + " " + x.hash).toLowerCase().includes(search.toLowerCase()))
    .sort((x, y) => x.ref.localeCompare(y.ref));
  function picked(x: Branch) {
    if (picker === "left") setLeft(x);
    if (picker === "right") setRight(x);
    if (picker === "branch") setBranch(x);
    if (picker === "log") {
      setTip(x);
      select(undefined);
    }
    setPath("");
    open(undefined);
  }
  const err = only.error || refs.error || log.error || files.error || patch.error;
  const compareLabel = (x?: Choice) => (x ? x.name + "  " + x.hash.slice(0, 7) : "选择分支");
  const fileList = (
    <Files
      key={mode}
      files={entries}
      choose={choose}
      openDiff={(f, side) => {
        try {
          panels.open({ panelId: "file-diff", params: diffTarget(r.repo, f.path, side, range) });
        } catch (error) {
          choose(f, side);
          fail(true);
          report("无法打开独立差异页，已切换到预览。" + String(error));
        }
      }}
      selected={path}
      stage={mode === "变更" ? stage : undefined}
      indexed={index}
      busy={busy}
    />
  );
  const preview = file ? (
    <View style={fill}>
      <Strip>
        {narrow && <Btn on={() => setPath("")}>‹ 返回</Btn>}
        {mode === "变更" && (
          <>
            <Btn disabled={file.status[1] === " "} active={!index} on={() => setIndex(false)}>
              未暂存
            </Btn>
            <Btn disabled={!staged(file)} active={index} on={() => setIndex(true)}>
              已暂存
            </Btn>
            <Btn on={() => stage(file, !index)}>{stageAction(file, index)}</Btn>
            {!index && patch.data && /^[ MAD][MD]$/.test(file.status) && (
              <Btn
                danger
                on={() =>
                  plan(
                    "回滚未暂存修改",
                    { kind: "restore", path, version: patch.data!.version },
                    path + "\n将丢弃此文件未暂存的内容，无法通过 Git 撤销。",
                  )
                }
              >
                回滚…
              </Btn>
            )}
          </>
        )}
        {mode === "比较" && (
          <Label>
            {a?.name} → {b?.name}
          </Label>
        )}
      </Strip>
      {patch.data ? (
        <Diff key={path + patch.data.version} text={patch.data.text} path={path} narrow={narrow} />
      ) : (
        <Note>{patch.error ? "无法加载差异" : "加载差异…"}</Note>
      )}
    </View>
  ) : (
    <View style={{ ...fill, justifyContent: "center", alignItems: "center" }}>
      <Note>选择文件查看差异</Note>
    </View>
  );
  return (
    <View style={fill}>
      <Strip>
        {(["变更", "日志", "比较", "分支"] as const).map((m) => (
          <Btn key={m} active={mode === m} disabled={busy} on={() => switchMode(m)}>
            {m === "变更" ? "变更 " + r.files.length : m}
          </Btn>
        ))}
        <Btn
          icon="GitBranch"
          on={() => {
            switchMode("分支");
            pick("branch");
          }}
        >
          {r.current}
        </Btn>
        <Btn on={() => plan("Fetch", { kind: "fetch" }, "更新所有远程跟踪分支")}>Fetch</Btn>
        <Btn on={() => plan("Pull", { kind: "pull" }, "仅快进 · " + r.tracking)}>Pull</Btn>
        <Btn on={() => plan("Push", { kind: "push" }, "推送当前分支到 " + r.tracking)} disabled={!r.tracking}>
          Push
        </Btn>
      </Strip>
      {r.operation && (
        <Bar wrap>
          <Label grow>{r.operation} 进行中</Label>
          <Btn
            on={() =>
              plan(
                "继续",
                { kind: "continue", operation: r.operation! },
                "先解决冲突并暂存文件，沿用默认提交信息。",
              )
            }
          >
            继续…
          </Btn>
          <Btn
            danger
            on={() => plan("中止", { kind: "abort", operation: r.operation! }, "放弃冲突处理期间的修改。")}
          >
            中止…
          </Btn>
        </Bar>
      )}
      {busy && <Note>Git 操作执行中…</Note>}
      {notice && (
        <View style={{ flexDirection: "row", maxHeight: 100 }}>
          <ScrollView style={fill}>
            <Note error={failure}>{notice}</Note>
          </ScrollView>
          <Btn on={() => report("")}>×</Btn>
        </View>
      )}
      {err && <Note error>{err.message}</Note>}
      {confirm ? (
        <View style={fill}>
          <Bar>
            <Label bold>
              {confirm.title} · {r.name} / {confirm.current}
            </Label>
          </Bar>
          <ScrollView style={fill}>
            <Note>{confirm.details}</Note>
          </ScrollView>
          <Bar>
            <Btn on={() => ask(undefined)}>取消</Btn>
            <Btn active disabled={busy} on={() => void execute(confirm)}>
              确认{confirm.title}
            </Btn>
          </Bar>
        </View>
      ) : picker ? (
        <View style={fill}>
          <Bar>
            <Label grow bold>
              {{ left: "左侧版本", right: "右侧版本", branch: "Git 分支", log: "日志范围" }[picker]}
            </Label>
            <Btn on={() => open(undefined)}>关闭</Btn>
          </Bar>
          <Field value={search} set={find} hint="搜索本地分支、远程分支、标签或哈希" />
          <FlatList
            data={options}
            keyExtractor={(x) => x.ref}
            renderItem={({ item: x }) => (
              <Pressable onPress={() => picked(x)} style={{ padding: 8, flexDirection: "row", gap: 10 }}>
                <Label color={c.foregroundMuted}>
                  {x.ref.startsWith("refs/tags/")
                    ? "标签"
                    : x.ref.startsWith("refs/remotes/")
                      ? "远程"
                      : "本地"}
                </Label>
                <Label grow color={x.ref === "refs/heads/" + r.current ? c.statusSuccess : c.foreground}>
                  {x.name}
                </Label>
                <Label code>{x.hash.slice(0, 8)}</Label>
              </Pressable>
            )}
          />
        </View>
      ) : mode === "分支" ? (
        <ScrollView style={fill}>
          <Bar>
            <Btn icon="GitBranch" wide on={() => pick("branch")}>
              {branch?.name ?? "选择分支或标签"}
            </Btn>
          </Bar>
          {branch?.ref && (
            <>
              <Note>
                {branch.ref} · {branch.hash.slice(0, 10)} {branch.upstream}
              </Note>
              <Bar wrap>
                <Btn on={() => plan("检出", { kind: "checkout", ref: branch.ref }, branch.ref)}>检出</Btn>
                <Btn disabled={!current} on={() => current && compare(current, branch)}>
                  与当前分支比较
                </Btn>
                <Btn
                  on={() => {
                    setTip(branch);
                    select(undefined);
                    switchMode("日志");
                  }}
                >
                  显示日志
                </Btn>
                <Btn
                  on={() =>
                    plan(
                      "将当前分支变基到所选版本",
                      { kind: "rebase", ref: branch.ref },
                      r.current + " → " + branch.ref + "\n将改写当前分支提交历史。仅在干净工作区执行。",
                    )
                  }
                >
                  变基…
                </Btn>
                <Btn
                  on={() =>
                    plan("合并到当前分支", { kind: "merge", ref: branch.ref }, branch.ref + " → " + r.current)
                  }
                >
                  合并…
                </Btn>
                {branch.ref.startsWith("refs/heads/") && branch.name !== r.current && (
                  <Btn
                    danger
                    on={() => plan("删除已合并分支", { kind: "delete", ref: branch.ref }, branch.name)}
                  >
                    删除…
                  </Btn>
                )}
              </Bar>
            </>
          )}
          <Note>新分支起点 · {compareLabel(branch ?? current)}</Note>
          <Field value={name} set={setName} hint="新分支名" />
          <Bar wrap>
            <Btn
              active
              disabled={!name || !(branch ?? current)}
              on={() =>
                plan(
                  "新建并检出",
                  { kind: "new", name, from: (branch ?? current)!.hash },
                  compareLabel(branch ?? current) + " → " + name,
                )
              }
            >
              新建并检出
            </Btn>
            <Btn
              disabled={!name}
              on={() => plan("重命名当前分支", { kind: "rename", name }, r.current + " → " + name)}
            >
              重命名当前分支
            </Btn>
            <Btn on={() => setBranch(undefined)}>重置起点</Btn>
          </Bar>
          <Bar>
            <Label bold grow>
              标签 · {compareLabel(branch ?? current)}
            </Label>
          </Bar>
          <Field value={tag} set={setTag} hint="新标签名" />
          <Bar>
            <Btn
              disabled={!tag || !(branch ?? current)}
              on={() =>
                plan(
                  "创建标签",
                  { kind: "tag", name: tag, hash: (branch ?? current)!.hash },
                  tag + " · " + compareLabel(branch ?? current),
                )
              }
            >
              新建标签
            </Btn>
          </Bar>
          <Bar>
            <Label bold grow>
              Stash
            </Label>
            <Btn
              disabled={!r.files.length}
              on={() => plan("储藏更改", { kind: "stash", message: "" }, "包含未跟踪文件，保存后清理工作区")}
            >
              储藏更改…
            </Btn>
          </Bar>
          {refs.data?.stashes.map((x, i) => (
            <Bar key={x.hash}>
              <Label grow>
                {i} · {x.title}
              </Label>
              <Btn on={() => plan("应用储藏", { kind: "apply", hash: x.hash }, x.title)}>应用</Btn>
            </Bar>
          ))}
        </ScrollView>
      ) : (
        <>
          {mode === "比较" && (
            <>
              <Bar>
                <Btn wide icon="GitBranch" on={() => pick("left")}>
                  {compareLabel(a)}
                </Btn>
                <Btn
                  on={() => {
                    setLeft(b);
                    setRight(a);
                    setPath("");
                  }}
                >
                  ⇄
                </Btn>
                <Btn wide icon="GitBranch" on={() => pick("right")}>
                  {compareLabel(b)}
                </Btn>
              </Bar>
              <Strip>
                <Btn
                  active={!fork}
                  on={() => {
                    setFork(false);
                    setPath("");
                  }}
                >
                  两端比较
                </Btn>
                <Btn
                  active={fork}
                  on={() => {
                    setFork(true);
                    setPath("");
                  }}
                >
                  从共同祖先比较
                </Btn>
                <Label color={c.foregroundMuted}>仅已提交内容</Label>
              </Strip>
              {range && (
                <Strip>
                  <Btn active={!direction} on={() => direct(undefined)}>
                    差异文件
                  </Btn>
                  <Btn active={direction === "left"} on={() => direct("left")}>
                    仅左侧提交
                  </Btn>
                  <Btn active={direction === "right"} on={() => direct("right")}>
                    仅右侧提交
                  </Btn>
                </Strip>
              )}
              {direction && range && (
                <Log
                  raw={only.data ?? ""}
                  select={(id) => {
                    select(id);
                    setTip(direction === "left" ? a : b);
                    switchMode("日志");
                  }}
                  limit={150}
                />
              )}
              {!range && <Note>选择两个不同版本，比较不会切换分支。</Note>}
            </>
          )}
          {mode === "日志" && !(narrow && file) && (
            <View style={{ flex: commit ? 1 : 3, minHeight: 135 }}>
              <Strip>
                <Btn icon="GitBranch" on={() => pick("log")}>
                  {tip?.name ?? "所有分支"}
                </Btn>
                <Btn
                  on={() => {
                    setTip(undefined);
                    select(undefined);
                    setPath("");
                  }}
                >
                  全部
                </Btn>
                {commit && (
                  <>
                    <Btn
                      active={pin === commit}
                      on={() => {
                        if (pin && pin !== commit) {
                          compare(
                            { name: pin.slice(0, 7), hash: pin },
                            { name: commit.slice(0, 7), hash: commit },
                          );
                          setPin(undefined);
                        } else setPin(pin ? undefined : commit);
                      }}
                    >
                      {pin && pin !== commit
                        ? "与 " + pin.slice(0, 7) + " 比较"
                        : pin
                          ? "取消选择"
                          : "选为比较起点"}
                    </Btn>
                    <Btn on={() => plan("Cherry-pick", { kind: "pick", hash: commit }, commit)}>
                      Cherry-pick
                    </Btn>
                    <Btn on={() => plan("Revert", { kind: "revert", hash: commit }, commit)}>Revert</Btn>
                    <Btn
                      on={() => {
                        setBranch({ name: commit.slice(0, 8), hash: commit, ref: "", upstream: "" });
                        switchMode("分支");
                      }}
                    >
                      从此提交新建分支
                    </Btn>
                  </>
                )}
              </Strip>
              {selectedLine && (
                <Bar>
                  <Label code color={c.accent}>
                    {selectedLine[1].slice(0, 10)}
                  </Label>
                  <Label grow>
                    {selectedLine[5]} · {selectedLine[3]} · {selectedLine[2]}
                  </Label>
                </Bar>
              )}
              <Log
                raw={log.data ?? ""}
                hash={commit}
                select={(id) => {
                  select(id);
                  setPath("");
                }}
                limit={limit}
                more={() => more(limit + 150 > 1000 ? 1000 : limit + 150)}
              />
            </View>
          )}
          {!direction && (mode === "变更" || range) && (
            <View style={{ ...fill, flex: 1.5, flexDirection: "row" }}>
              {(!narrow || !file) && (
                <View style={{ width: narrow ? "100%" : 300, borderRightWidth: 1, borderColor: c.border }}>
                  {fileList}
                  {mode === "变更" && (
                    <>
                      <Bar>
                        <Label grow>暂存区 · {indexed.length}</Label>
                        <Btn
                          disabled={!r.files.length || r.files.some(conflicted)}
                          on={() =>
                            plan(
                              "全部暂存",
                              { kind: "stage", paths: r.files.map((f) => f.path) },
                              r.files.map((f) => f.path).join("\n"),
                            )
                          }
                        >
                          全部暂存
                        </Btn>
                      </Bar>
                      <Field value={msg} set={setMsg} multi hint="提交说明" />
                      <Bar>
                        <Btn
                          active
                          disabled={busy || !!r.operation || !msg.trim() || !indexed.length}
                          on={() =>
                            plan(
                              "提交",
                              { kind: "commit", message: msg, index: r.index },
                              msg + "\n\n" + indexed.map((f) => f.path).join("\n"),
                            )
                          }
                        >
                          提交已暂存 ({indexed.length})
                        </Btn>
                        <Btn
                          disabled={!indexed.length}
                          on={() =>
                            plan(
                              "取消全部暂存",
                              { kind: "unstage", paths: indexed.map((f) => f.path) },
                              indexed.map((f) => f.path).join("\n"),
                            )
                          }
                        >
                          取消暂存
                        </Btn>
                      </Bar>
                    </>
                  )}
                </View>
              )}
              {(!narrow || file) && preview}
            </View>
          )}
        </>
      )}
    </View>
  );
}
