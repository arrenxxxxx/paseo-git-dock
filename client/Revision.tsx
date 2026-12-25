import { Menu, type Anchor } from "./Menu";
import { useLabels } from "./i18n";
import { useContext, useState } from "react";
import { View, TextInput, useWindowDimensions } from "react-native";
import { FlatList, copyText } from "@getpaseo/plugin/client/ui";
import { useRpc } from "@getpaseo/plugin/client";
import { useQuery } from "@tanstack/react-query";
import { inspect, type Operation, type Step, type Inspection } from "../shared/api";
import { Dialog, Btn, MenuRow, Strip, Bar, Field, Label, Note, Check, Theme, mono, fill } from "./ui";
import { type DockActions, type Popup, short, at } from "./actions";
export function useInspect(d: DockActions, query: Inspection, enabled = true) {
  const read = useRpc(inspect);
  return useQuery({
    queryKey: ["inspect", d.scope, d.repo.head, d.revision, query],
    queryFn: () => read({ ...d.scope, query }),
    enabled,
    retry: false,
  });
}
export function CommitMenu({
  d,
  hash,
  anchor,
  selected,
  selectLog,
}: {
  d: DockActions;
  hash: string;
  anchor: Anchor;
  selected?: string;
  selectLog?: (pin?: string, local?: boolean) => void;
}) {
  const { t, feedback } = useLabels();
  const { colors: c } = useContext(Theme);
  const { repo: r, plan, show } = d;
  const details = useInspect(d, { kind: "details", hash });
  const [page, open] = useState<"pick" | "revert" | "reset" | "more">();
  const [mode, set] = useState<Extract<Operation, { kind: "reset" }>["mode"]>("mixed"),
    [noCommit, toggle] = useState(false),
    [mainline, parent] = useState("");
  const other = selected !== hash ? selected : undefined;
  const title =
    page === "pick"
      ? "Cherry-pick"
      : page === "revert"
        ? "Revert"
        : page === "reset"
          ? t("reset")
          : page === "more"
            ? t("more")
            : t("commitTitle");
  const line = <View style={{ height: 1, backgroundColor: c.border, margin: 5 }} />;
  const resetHint = {
    hard: t("discardLocalTrackedEditsObstructing"),
    soft: t("keepIndexAndWorktree"),
    mixed: t("resetIndexKeepWorktree"),
    keep: t("keepLocalEditsStopOn"),
    merge: t("keepUnstagedEditsStopOn"),
  }[mode];
  return (
    <Menu
      anchor={anchor}
      label={title + " " + short(hash)}
      width={370}
      height={440}
      close={() => show()}
      back={
        page
          ? () => {
              toggle(false);
              parent("");
              open(page === "reset" ? "more" : undefined);
            }
          : undefined
      }
    >
      {!page ? (
        <>
          <View style={{ paddingHorizontal: 10, paddingVertical: 5, gap: 3 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <Label code grow color={c.link}>
                {short(hash)}
              </Label>
              <Btn quiet compact iconOnly icon="Copy" on={() => void copyText(hash)}>
                {t("copyHash")}
              </Btn>
              <Btn quiet compact disabled={!details.data} on={() => void copyText(details.data ?? "")}>
                {t("copyMessage")}
              </Btn>
            </View>
            <MenuRow
              title={
                details.data?.split("\n")[0] ||
                (details.error ? feedback(details.error.message) : t("loading"))
              }
              detail={t("details") + " ›"}
              on={() => show({ kind: "read", title: short(hash), query: { kind: "details", hash } })}
            />
          </View>
          {line}
          {selectLog && (
            <MenuRow
              icon="GitCompare"
              title={other ? t("compare") : t("setComparisonBase")}
              detail={other ? short(other) + " → " + short(hash) : undefined}
              on={() => selectLog(other ?? hash)}
            />
          )}
          <MenuRow
            title={t("compareWithLocalWorktree")}
            icon="GitCompare"
            on={() => (selectLog ? selectLog(undefined, true) : d.compare(at(hash), undefined, true))}
          />
          <MenuRow title={t("browseRevision")} icon="FolderTree" on={() => show({ kind: "tree", hash })} />
          {line}
          <MenuRow title="Cherry-pick" icon="GitCommitHorizontal" detail="›" on={() => open("pick")} />
          <MenuRow title="Revert" icon="Undo2" detail="›" on={() => open("revert")} />
          <MenuRow
            title={t("createPatch") + "…"}
            icon="FileText"
            on={() => show({ kind: "export", range: { mode: "commit", hash } })}
          />
          {line}
          <MenuRow
            title={t("newBranchOrTag") + "…"}
            icon="Plus"
            on={() => show({ kind: "new", from: at(hash) })}
          />
          <MenuRow
            title={t("checkOutRevision") + "…"}
            icon="GitBranch"
            on={() => plan(t("checkOutRevision"), { kind: "detach", hash }, t("detachHead") + " " + hash)}
          />
          <MenuRow title={t("more")} icon="Ellipsis" detail="›" on={() => open("more")} />
        </>
      ) : page === "more" ? (
        <>
          <MenuRow
            title={t("pushUpToCommit") + "…"}
            icon="ArrowUpRight"
            on={() => show({ kind: "push", hash })}
          />
          {line}
          {!!r.index &&
            (["fixup", "squash"] as const).map((kind) => (
              <MenuRow
                key={kind}
                title={kind === "fixup" ? "Fixup" : "Squash"}
                icon="GitMerge"
                on={() =>
                  plan(
                    kind === "fixup" ? "Fixup" : "Squash",
                    { kind: "fixup", hash, index: r.index, squash: kind === "squash" },
                    t("commitStagedChangesTargeting") +
                      " " +
                      short(hash) +
                      " " +
                      t("combineLaterDuringRebase"),
                  )
                }
              />
            ))}
          <MenuRow
            title={t("interactiveRebase") + "…"}
            icon="List"
            on={() => show({ kind: "rewrite", hash })}
          />
          {hash === r.head && (
            <MenuRow
              title={t("undoLastCommit") + "…"}
              icon="Undo2"
              on={() => plan(t("undoLastCommit"), { kind: "undo" }, t("returnToFirstParentAnd"))}
            />
          )}
          <MenuRow
            title={t("resetCurrentBranchHere")}
            icon="RotateCcw"
            danger
            detail="›"
            on={() => open("reset")}
          />
        </>
      ) : page === "reset" ? (
        <View style={{ padding: 8, gap: 10 }}>
          <Label code>
            {r.current} → {short(hash)}
          </Label>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
            {(["soft", "mixed", "hard", "keep", "merge"] as const).map((x) => (
              <Btn key={x} active={x === mode} on={() => set(x)}>
                {x}
              </Btn>
            ))}
          </View>
          <Label wrap color={mode === "hard" ? c.statusDanger : c.foregroundMuted}>
            {resetHint}
          </Label>
          <Btn
            danger={mode === "hard"}
            primary
            on={() =>
              plan(t("reset"), { kind: "reset", hash, mode }, r.current + " → " + hash + "\n" + resetHint)
            }
          >
            {t("resetCurrentBranchHere") + "…"}
          </Btn>
        </View>
      ) : (
        <View style={{ padding: 8, gap: 10 }}>
          <Label code>
            {short(hash)} → {r.current}
          </Label>
          <Check value={noCommit} set={toggle}>
            {t("applyWithoutCommit")}
          </Check>
          <Field value={mainline} set={parent} hint={t("mergeCommitsRequireAParent")} />
          <Btn
            primary
            on={() =>
              plan(
                title,
                { kind: page, hash, noCommit, mainline: Number(mainline) || undefined },
                hash + " → " + r.current,
              )
            }
          >
            {title + "…"}
          </Btn>
        </View>
      )}
    </Menu>
  );
}
type Row = Step & { subject: string };
export function Rewrite({ d, hash }: { d: DockActions; hash: string }) {
  const { t, feedback } = useLabels();
  const data = useInspect(d, { kind: "sequence", hash });
  const [draft, change] = useState<Row[]>(),
    [msg, write] = useState("");
  const rows: Row[] =
    draft ?? (data.data ? JSON.parse(data.data).map((r: Row) => ({ ...r, action: "pick" })) : []);
  function move(i: number, offset: number) {
    const copy = rows.slice();
    copy.splice(i + offset, 0, ...copy.splice(i, 1));
    change(copy);
  }
  const reword = rows.some((x) => x.action === "reword");
  return (
    <Dialog
      title={t("rebaseTitle") + " " + d.repo.current}
      width={740}
      close={() => d.show()}
      actions={
        <>
          <Btn on={() => d.show()}>{t("cancel")}</Btn>
          <Btn
            primary
            disabled={!rows.length || (reword && !msg.trim())}
            on={() =>
              d.plan(
                t("startRebase"),
                {
                  kind: "rewrite",
                  start: hash,
                  steps: rows.map(({ hash, action }) => ({ hash, action })),
                  message: reword ? msg : undefined,
                },
                t("rewriteHistoryFromTopTo") +
                  "\n" +
                  rows.map((x) => x.action + "  " + short(x.hash) + "  " + x.subject).join("\n"),
              )
            }
          >
            {t("startRebase") + "…"}
          </Btn>
        </>
      }
    >
      {data.error && <Note error>{feedback(data.error.message)}</Note>}
      {rows.map((x, i) => (
        <View key={x.hash}>
          <Bar>
            <Label grow>
              {short(x.hash)} {x.subject}
            </Label>
            <Btn disabled={!i} on={() => move(i, -1)}>
              ↑
            </Btn>
            <Btn disabled={i === rows.length - 1} on={() => move(i, 1)}>
              ↓
            </Btn>
          </Bar>
          <Strip>
            {(["pick", "edit", "reword", "fixup", "squash", "drop"] as const).map((a) => (
              <Btn
                key={a}
                disabled={a === "reword" && reword && x.action !== "reword"}
                active={a === x.action}
                danger={a === "drop"}
                on={() => change(rows.map((r) => (r === x ? { ...x, action: a } : r)))}
              >
                {a}
              </Btn>
            ))}
          </Strip>
          {x.action === "reword" && <Field value={msg} set={write} multi hint={t("newCommitMessage")} />}
        </View>
      ))}
    </Dialog>
  );
}

export function Reader({
  d,
  p,
}: {
  d: DockActions;
  p: Extract<Popup, { kind: "read" | "tree" | "export" | "versions" }> | { kind: "ignored" | "reflog" };
}) {
  const { t, feedback } = useLabels();
  const [exclude, edit] = useState<string>();
  const q = p.kind === "read" ? p.query : p;
  const query = useInspect(d, q);
  const [filter, set] = useState("");
  const close = () => d.show();
  const title =
    p.kind === "read"
      ? p.title
      : p.kind === "tree"
        ? t("browse") + " " + short(p.hash)
        : p.kind === "versions"
          ? p.path
          : p.kind === "ignored"
            ? t("ignoredFiles")
            : p.kind === "reflog"
              ? t("reflog")
              : t("createPatch");
  const text = query.data ?? "";
  if (q.kind === "exclude" && query.isSuccess)
    return (
      <Dialog
        title={title}
        width={600}
        close={close}
        actions={
          <Btn
            primary
            disabled={exclude === undefined || exclude === text}
            on={() => d.run(t("save"), { kind: "saveExclude", previous: text, text: exclude ?? text })}
          >
            {t("save")}
          </Btn>
        }
      >
        <Field value={exclude ?? text} set={edit} hint="info/exclude" multi />
      </Dialog>
    );
  const list = p.kind === "tree" || p.kind === "ignored" || p.kind === "reflog";
  return (
    <Dialog
      title={title}
      width={p.kind === "versions" ? 1150 : 820}
      close={close}
      actions={
        !list &&
        p.kind !== "versions" && (
          <Btn disabled={!text} on={() => void copyText(text)}>
            {t("copy")}
            {p.kind === "export" ? t("patch") : t("content")}
          </Btn>
        )
      }
    >
      {query.error ? (
        <Note error>{feedback(query.error.message)}</Note>
      ) : query.isPending ? (
        <Note>{t("reading") + "…"}</Note>
      ) : list ? (
        <View style={{ height: 390 }}>
          <Field value={filter} set={set} hint={t("filter")} />
          <FlatList
            data={text
              .split(p.kind === "reflog" ? "\n" : "\0")
              .filter((x) => x && x.toLowerCase().includes(filter.toLowerCase()))}
            keyExtractor={(_, i) => String(i)}
            ListEmptyComponent={<Note>{t("noEntries")}</Note>}
            renderItem={({ item: path }) =>
              p.kind === "reflog" ? (
                <MenuRow
                  title={path.slice(path.indexOf("\t") + 1)}
                  detail={short(path)}
                  on={(e) =>
                    d.show({
                      kind: "commit",
                      hash: path.split("\t")[0],
                      anchor: { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY },
                    })
                  }
                />
              ) : p.kind === "tree" ? (
                <Bar>
                  <Btn
                    wide
                    on={() =>
                      d.show({
                        kind: "read",
                        title: path,
                        query: { kind: "content", hash: p.hash, path },
                      })
                    }
                  >
                    {path}
                  </Btn>
                  <Btn on={() => d.history(at(p.hash), path)}>{t("history")}</Btn>
                  <Btn
                    on={() =>
                      d.show({
                        kind: "read",
                        title: path,
                        query: { kind: "blame", path, hash: p.hash },
                      })
                    }
                  >
                    {t("annotate")}
                  </Btn>
                  <Btn
                    on={() =>
                      d.plan(
                        t("getFile"),
                        { kind: "getFile", path, hash: p.hash },
                        short(p.hash) + " → " + path,
                      )
                    }
                  >
                    {t("get") + "…"}
                  </Btn>
                </Bar>
              ) : (
                <MenuRow
                  title={path}
                  detail={t("addGit")}
                  on={() => d.plan(t("forceAdd"), { kind: "addIgnored", path }, path)}
                />
              )
            }
          />
        </View>
      ) : p.kind === "versions" ? (
        <ThreeWay path={p.path} d={d} raw={text} />
      ) : (
        <Label wrap code>
          {text || t("noContent")}
        </Label>
      )}
    </Dialog>
  );
}
function ThreeWay({ path, d, raw }: { path: string; d: DockActions; raw: string }) {
  const { t } = useLabels();

  const v = JSON.parse(raw);
  const [result, edit] = useState<string>(),
    [base, toggle] = useState(false);
  const { colors: c, fontSize } = useContext(Theme);
  const stacked = useWindowDimensions().width < 750;
  const paneStyle = {
    ...(stacked ? {} : fill),
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: c.input,
  } as const;
  const pane = (name: string, content: string | null, side?: "ours" | "theirs") => (
    <View style={paneStyle}>
      <Bar>
        <Label bold grow>
          {name}
        </Label>
        {side && (
          <Btn
            on={() =>
              d.plan(
                t("accept") + name,
                { kind: "resolve", side, path, version: v.version },
                path + (content === null ? " " + t("willBeDeleted") : " " + t("willBeOverwrittenAndStaged")),
              )
            }
          >
            {t("accept")}
          </Btn>
        )}
      </Bar>
      <View style={{ padding: 8 }}>
        <Label code wrap>
          {v.binary ? t("binaryFile") : (content ?? t("fileMissing"))}
        </Label>
      </View>
    </View>
  );
  return (
    <>
      <Bar wrap>
        {v.conflict ? (
          <>
            <Check value={base} set={toggle}>
              {t("showMergeBase")}
            </Check>
            <Btn
              primary
              disabled={v.binary || v.working === null || base}
              on={() =>
                d.plan(
                  t("applyMergeResult"),
                  {
                    kind: "resolve",
                    path,
                    version: v.version,
                    side: "edited",
                    text: result ?? v.working,
                  },
                  path +
                    " " +
                    t("willBeWrittenAndStaged") +
                    (/^([<=>])\1{6}/m.test(result ?? v.working) ? t("conflictMarkersRemain") : ""),
                )
              }
            >
              {t("applyAndStage") + "…"}
            </Btn>
          </>
        ) : (
          <Label>{t("threeVersions")}</Label>
        )}
      </Bar>
      <View style={{ flexDirection: stacked ? "column" : "row", gap: 8 }}>
        {v.conflict ? (
          <>
            {pane(t("oursStage"), v.ours, "ours")}
            {base ? (
              pane(t("mergeBase"), v.base)
            ) : (
              <View style={paneStyle}>
                <Bar>
                  <Label bold>{t("mergeResult")}</Label>
                </Bar>
                <TextInput
                  multiline
                  editable={!v.binary}
                  style={{
                    color: c.foreground,
                    backgroundColor: c.input,
                    fontFamily: mono,
                    fontSize: fontSize?.code ?? 13,
                    padding: 8,
                    minHeight: 300,
                    textAlignVertical: "top",
                  }}
                  value={v.binary ? "" : (result ?? v.working ?? "")}
                  onChangeText={edit}
                />
              </View>
            )}
            {pane(t("theirsStage"), v.theirs, "theirs")}
          </>
        ) : (
          <>
            {pane("HEAD", v.head)}
            {pane(t("stagingArea"), v.index)}
            {pane(t("local"), v.working)}
          </>
        )}
      </View>
    </>
  );
}
export function PatchForm({ d }: { d: DockActions }) {
  const { t, feedback } = useLabels();
  const [text, set] = useState(""),
    [reverse, toggle] = useState(false);
  const read = useRpc(inspect);
  const [result, report] = useState("");
  return (
    <Dialog
      title={t("applyPatch")}
      close={() => d.show()}
      width={700}
      actions={
        <>
          <Btn
            disabled={!text}
            on={() =>
              void read({
                ...d.scope,
                query: { kind: "checkPatch", text, reverse },
              }).then(
                (x) => report(feedback(x)),
                (e) => report(feedback(String(e))),
              )
            }
          >
            {t("check")}
          </Btn>
          <Btn
            disabled={!text}
            primary
            on={() => d.run(t("applyPatch"), { kind: "applyPatch", text, reverse })}
          >
            {t("apply")}
          </Btn>
        </>
      }
    >
      <Field
        value={text}
        set={(v) => {
          set(v);
          report("");
        }}
        hint={t("pasteGitPatch")}
        multi
      />
      <Check
        value={reverse}
        set={(v) => {
          toggle(v);
          report("");
        }}
      >
        {t("applyInReverse")}
      </Check>
      {!!result && <Note>{result}</Note>}
    </Dialog>
  );
}

export function Split({ d, path }: { d: DockActions; path: string }) {
  const { t } = useLabels();
  const [message, set] = useState("");
  return (
    <Dialog
      title={t("extractChange")}
      close={() => d.show()}
      actions={
        <Btn
          primary
          disabled={!message.trim()}
          on={() => d.run(t("extractChange"), { kind: "split", path, message })}
        >
          {t("extractChange")}
        </Btn>
      }
    >
      <Note>{t("rewriteLastCommit") + " · " + short(d.repo.head) + "\n" + path}</Note>
      <Field value={message} set={set} multi hint={t("newCommitMessage")} />
    </Dialog>
  );
}
