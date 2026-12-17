import { useLabels } from "./i18n";
import { useContext, useState } from "react";
import { View } from "react-native";
import { FlatList } from "@getpaseo/plugin/client/ui";
import { Bar, Btn, Field, Label, Check, Dialog, MenuRow, Note, fill, Theme, useColors } from "./ui";
import { useInspect } from "./Revision";
import type { DockActions } from "./actions";
import { conflicted, staged } from "./file-tree";

export function CommitBox({
  d,
  selected,
  msg,
  write,
  amend,
  set,
  choose,
  manual,
  toggle,
  busy,
}: {
  d: DockActions;
  selected: string[];
  msg: string | undefined;
  write: (s: string) => void;
  amend: boolean;
  set: (v: boolean) => void;
  choose: (s: string[]) => void;
  manual: boolean;
  toggle: () => void;
  busy: boolean;
}) {
  const { t } = useLabels();

  const { colors: c, spacious } = useContext(Theme);
  const { repo: r, run, plan } = d;
  const [options, more] = useState(false);
  const [author, name] = useState(""),
    [signoff, off] = useState(false),
    [sign, gpg] = useState(false),
    [skip, hooks] = useState(false);
  const details = useInspect(d, { kind: "details", hash: r.head }, amend);
  const paths = manual ? selected : r.files.filter(staged).map((f) => f.path);
  const eligible = r.files.filter((f) => !conflicted(f));
  const eligiblePaths = eligible.map((f) => f.path);
  const message = msg ?? (amend ? (details.data?.trimEnd() ?? "") : "");
  const disabled =
    busy || !!r.operation || !message.trim() || (!paths.length && !amend) || r.files.some(conflicted);
  function commit(push: boolean) {
    const title = (amend ? t("amend") : t("commit")) + (push ? t("andPush") : "");
    const op = {
      kind: "commit" as const,
      message,
      index: r.index,
      only: manual && paths.length ? paths : undefined,
      amend,
      signoff,
      sign,
      author: author.trim() || undefined,
      skipHooks: skip,
      push,
    };
    plan(
      title,
      op,
      [
        message,
        amend ? t("rewriteLastCommit") + " " + r.head.slice(0, 8) : "",
        push ? t("pushTo") + " " + r.tracking : "",
        op.only ? t("wholeFiles") : t("stagingArea"),
        ...paths,
      ]
        .filter(Boolean)
        .join("\n"),
    );
  }
  return (
    <View
      style={{
        borderTopWidth: 1,
        borderColor: c.border,
        paddingHorizontal: spacious ? 5 : 0,
        paddingVertical: spacious ? 9 : 5,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 6,
          paddingHorizontal: 10,
          paddingBottom: 3,
        }}
      >
        <Btn compact icon="ListChecks" active={manual} on={toggle}>
          {manual ? t("selectFiles") : t("stagingArea")} · {paths.length}
        </Btn>
        {manual && (
          <Btn on={() => choose(paths.length ? [] : eligiblePaths)}>
            {paths.length ? t("clear") : t("selectAll")}
          </Btn>
        )}
        <View style={{ flexGrow: 1 }} />
        <Btn compact icon={amend ? "SquareCheck" : "Square"} active={amend} on={() => set(!amend)}>
          {t("amend")}
        </Btn>
        <Btn compact iconOnly icon="Settings2" active={options} on={() => more(!options)}>
          {t("commitOptions")}
        </Btn>
      </View>
      {options && (
        <Dialog
          title={t("commitOptions")}
          close={() => more(false)}
          actions={
            <Btn primary on={() => more(false)}>
              {t("done")}
            </Btn>
          }
        >
          <Bar wrap>
            {!manual && (
              <>
                <Btn
                  disabled={busy || !eligible.length}
                  on={() => {
                    more(false);
                    run(t("stageAll"), { kind: "stage", paths: eligiblePaths });
                  }}
                >
                  {t("stageAll")}
                </Btn>
                <Btn
                  disabled={busy || !paths.length}
                  on={() => {
                    more(false);
                    run(t("unstage"), { kind: "unstage", paths });
                  }}
                >
                  {t("unstage")}
                </Btn>
              </>
            )}
            <Btn
              disabled={!eligible.length}
              on={() => {
                more(false);
                d.show({
                  kind: "stash",
                  paths: manual && paths.length ? paths : undefined,
                });
              }}
            >
              {t("stash") + "…"}
            </Btn>
          </Bar>
          <Field value={author} set={name} hint={t("authorEmailExampleCom")} />
          <Check value={signoff} set={off}>
            {t("addSignedOffBy")}
          </Check>
          <Check value={sign} set={gpg}>
            {t("signWithGpg")}
          </Check>
          <Check value={skip} set={hooks}>
            {t("skipHooksNoVerify")}
          </Check>
          <Btn
            on={() =>
              run(t("stageTrackedFiles"), {
                kind: "stage",
                paths: eligible.filter((f) => f.status !== "??").map((f) => f.path),
              })
            }
            disabled={!eligible.some((f) => f.status !== "??")}
          >
            {t("stageTrackedOnly")}
          </Btn>
        </Dialog>
      )}
      {spacious && (
        <View style={{ paddingHorizontal: 10, paddingTop: 6 }}>
          <Label bold>
            {t("commit")} → {r.current}
          </Label>
        </View>
      )}
      <Field value={message} set={write} hint={t("commitMessage")} multi />
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          gap: 8,
          alignItems: "center",
          paddingHorizontal: 10,
          paddingVertical: 5,
        }}
      >
        <Btn
          primary
          wide
          icon="GitCommitHorizontal"
          disabled={disabled || (manual && !paths.length && !!r.index)}
          on={() => commit(false)}
        >
          {amend ? t("amendCommit") : t("commit")} ({paths.length})
        </Btn>
        <Btn
          icon="ArrowUpRight"
          iconOnly
          disabled={disabled || !r.tracking || (manual && !paths.length && !!r.index)}
          on={() => commit(true)}
        >
          {t("commitAndPush") + "…"}
        </Btn>
      </View>
    </View>
  );
}

export function StashForm({ d, paths }: { d: DockActions; paths?: string[] }) {
  const { t } = useLabels();

  const [message, set] = useState(""),
    [keep, toggle] = useState(false),
    [tracked, only] = useState(false),
    [shelf, save] = useState(false);
  return (
    <Dialog
      title={shelf ? t("shelveChanges") : t("stashChanges")}
      close={() => d.show()}
      actions={
        <Btn
          primary
          on={() =>
            d.run(shelf ? t("shelve") : t("stash"), {
              kind: "stash",
              paths,
              message,
              keep,
              tracked,
              shelf,
            })
          }
        >
          {shelf ? t("shelve") : t("stash")}
        </Btn>
      }
    >
      <Note>{paths?.join("\n") ?? d.repo.current + " " + t("moveWorkingChangesToStash")}</Note>
      <Field value={message} set={set} hint={t("descriptionOptional")} />
      <Check value={keep} set={toggle}>
        {t("keepIndex")}
      </Check>
      <Check value={!tracked} set={(v) => only(!v)}>
        {t("includeUntrackedFiles")}
      </Check>
      <Check value={shelf} set={save}>
        {t("markAsShelvedInGit")}
      </Check>
    </Dialog>
  );
}
export function StashList({
  d,
  selected,
  select,
}: {
  d: DockActions;
  selected?: string;
  select: (x: string) => void;
}) {
  const { t } = useLabels();

  const { show, plan, refs } = d;
  const items = refs?.stashes ?? [];
  const [name, set] = useState(""),
    [index, toggle] = useState(false);
  const item = items.find((i) => i.hash === selected);
  const c = useColors();
  return (
    <View
      style={{
        ...fill,
        borderRightWidth: 1,
        borderColor: c.border,
      }}
    >
      <Bar wrap>
        <Btn disabled={!d.repo.files.length} icon="Plus" on={() => show({ kind: "stash" })}>
          {t("stashChanges") + "…"}
        </Btn>
        <Btn
          danger
          disabled={!items.length}
          on={() =>
            plan(
              t("clearStashes"),
              { kind: "clear", hashes: items.map((i) => i.hash) },
              t("permanentlyDeleteAll") + " " + items.length + " " + t("stashesAndShelves"),
            )
          }
        >
          {t("clear") + "…"}
        </Btn>
      </Bar>
      <FlatList
        data={items}
        keyExtractor={(_, i) => String(i)}
        ListEmptyComponent={<Note>{t("noStashes")}</Note>}
        renderItem={({ item: x, index: i }) => (
          <MenuRow
            title={x.title}
            detail={"@{" + i + "}"}
            icon="Archive"
            active={x.hash === selected}
            on={() => select(x.hash)}
          />
        )}
      />
      {item && (
        <>
          <Check value={index} set={toggle}>
            {t("restoreIndex")}
          </Check>
          <Bar wrap>
            <Btn on={() => d.run(t("applyStash"), { kind: "apply", hash: item.hash, index })}>
              {t("apply")}
            </Btn>
            <Btn
              on={() =>
                plan(
                  t("popStash"),
                  { kind: "pop", hash: item.hash, index },
                  t("deleteAfterSuccessfulApplication") + " " + item.title,
                )
              }
            >
              {t("pop") + "…"}
            </Btn>
            <Btn danger on={() => plan(t("dropStash"), { kind: "drop", hash: item.hash }, item.title)}>
              {t("delete") + "…"}
            </Btn>
          </Bar>
          <Field value={name} set={set} hint={t("restoreToNewBranch")} />
          <Btn
            disabled={!name}
            on={() =>
              plan(
                t("restoreToNewBranch"),
                { kind: "unstashAs", hash: item.hash, name },
                item.title + " → " + name + t("removesStashOnSuccess"),
              )
            }
          >
            {t("restoreToNewBranch") + "…"}
          </Btn>
        </>
      )}
    </View>
  );
}
