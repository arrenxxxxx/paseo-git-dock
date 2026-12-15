import { useLabels } from "./i18n";
import { useState } from "react";
import { View } from "react-native";
import { FlatList, copyText } from "@getpaseo/plugin/client/ui";
import type { Branch, Operation } from "../shared/api";
import { Dialog, Btn, Bar, Field, Label, Check, MenuRow, Note, fill, useColors, Strip } from "./ui";
import { type DeskActions, type Popup, type Choice, short } from "./actions";

export function BranchList({
  desk,
  target,
  side = false,
}: {
  desk: DeskActions;
  target: "left" | "right" | "branch" | "log";
  side?: boolean;
}) {
  const { t, locale } = useLabels();

  const { repo, refs, pick, show } = desk;
  const [search, set] = useState(""),
    [collapsed, fold] = useState<string[]>([]),
    [group, toggle] = useState(false),
    [recent, setRecent] = useState(false),
    [stars, setStars] = useState(false);
  const c = useColors();
  const groups = new Map<string, Branch[]>();
  for (const x of refs?.branches ?? []) {
    if (stars && !desk.favorites.includes(x.ref)) continue;
    if (recent && (!x.ref.startsWith("refs/heads/") || [...groups.values()].flat().length >= 10)) continue;
    if (!(x.ref + " " + x.hash).toLowerCase().includes(search.toLowerCase())) continue;
    const type = x.ref.startsWith("refs/tags/")
      ? t("tags")
      : x.ref.startsWith("refs/remotes/")
        ? t("remoteBranches")
        : t("localBranches");
    const key =
      type + (group && x.name.includes("/") ? " / " + x.name.slice(0, x.name.lastIndexOf("/")) : "");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(x);
  }
  const rows = [...groups]
    .sort(([a], [b]) => a.localeCompare(b, locale))
    .flatMap(([k, items]): (string | Branch)[] => [k, ...(!search && collapsed.includes(k) ? [] : items)]);
  const current = repo.head !== "(initial)" ? { hash: repo.head, name: repo.current } : undefined;
  return (
    <View
      style={
        side
          ? {
              ...fill,
              width: 212,
              flex: undefined,
              borderRightWidth: 1,
              borderColor: c.border,
            }
          : { height: 360 }
      }
    >
      <Field value={search} set={set} hint={t("findBranchTagOrHash")} />
      <Strip>
        {target === "branch" && current && (
          <Btn icon="Plus" on={() => show({ kind: "new", from: current })}>
            {t("newBranch")}
          </Btn>
        )}
        {target === "log" && <Btn on={() => desk.history()}>{t("allBranches")}</Btn>}
        <Btn icon="FolderTree" on={() => toggle(!group)} active={group}>
          {t("byPrefix")}
        </Btn>
        <Btn icon="Star" active={stars} on={() => setStars(!stars)}>
          {t("favorite")}
        </Btn>
        <Btn active={recent} on={() => setRecent(!recent)}>
          {t("recent")}
        </Btn>
        {target === "branch" && (
          <Btn icon="Download" on={() => desk.run("Fetch", { kind: "fetch" })}>
            {locale === "zh-CN" ? "Fetch" : t("fetch")}
          </Btn>
        )}
      </Strip>
      <FlatList
        data={rows}
        keyExtractor={(x) => (typeof x === "string" ? x : x.ref)}
        ListEmptyComponent={<Note>{t("noMatchingRefs")}</Note>}
        renderItem={({ item: x }) => {
          if (typeof x === "string")
            return (
              <MenuRow
                title={x}
                detail={String(groups.get(x)?.length)}
                icon={!search && collapsed.includes(x) ? "ChevronRight" : "ChevronDown"}
                on={() => fold(collapsed.includes(x) ? collapsed.filter((y) => y !== x) : [...collapsed, x])}
              />
            );
          const active = x.ref === "refs/heads/" + repo.current;
          return (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                paddingLeft: 6,
              }}
            >
              <View style={fill}>
                <MenuRow
                  title={x.name}
                  active={active}
                  icon={active ? "Check" : x.ref.startsWith("refs/tags/") ? "Tag" : "GitBranch"}
                  detail={side ? undefined : x.upstream || short(x.hash)}
                  on={() => pick(target, x)}
                />
              </View>
              {!side && (
                <Btn active={desk.favorites.includes(x.ref)} on={() => desk.favorite(x.ref)}>
                  {desk.favorites.includes(x.ref) ? "★" : "☆"}
                </Btn>
              )}
              {side && <Btn on={() => show({ kind: "branch", branch: x })}>···</Btn>}
            </View>
          );
        }}
      />
    </View>
  );
}

export function BranchDialog({
  desk,
  p,
}: {
  desk: DeskActions;
  p: Extract<Popup, { kind: "branch" | "new" | "refs" }>;
}) {
  const { t } = useLabels();

  const { repo: r, refs, show, run, plan } = desk;
  const close = () => show();
  const b = p.kind === "branch" ? p.branch : undefined;
  const [name, set] = useState(""),
    [message, write] = useState(""),
    [stay, keep] = useState(false),
    [force, replace] = useState(false),
    [tag, tagging] = useState(false);
  const [mode, method] = useState<Extract<Operation, { kind: "merge" }>["mode"]>();
  const [remote, setRemote] = useState(refs?.remotes?.[0]?.name ?? "");
  const merged = refs?.branches.filter((x) => x.merged && x.name !== r.current) ?? [];
  if (p.kind === "refs")
    return (
      <Dialog
        title={
          {
            branch: t("gitBranches"),
            left: t("leftRevision"),
            right: t("rightRevision"),
            log: t("logRange"),
          }[p.target]
        }
        close={close}
      >
        <BranchList desk={desk} target={p.target} />
        {p.target === "branch" && (
          <Bar wrap>
            <Btn on={() => show({ kind: "remotes" })}>{t("manageRemotes")}</Btn>
            <Btn on={() => show({ kind: "worktrees" })}>{t("worktrees")}</Btn>
            {merged.length > 0 && (
              <Btn
                on={() =>
                  plan(
                    t("cleanMergedBranches"),
                    { kind: "cleanup", refs: merged.map((x) => x.ref) },
                    merged.map((x) => x.name).join("\n"),
                  )
                }
              >
                {t("mergedCount")}
                {merged.length})
              </Btn>
            )}
          </Bar>
        )}
      </Dialog>
    );
  if (p.kind === "new") {
    const from: Choice = p.from;
    return (
      <Dialog
        title={t("from") + " " + from.name + " " + t("create")}
        close={close}
        actions={
          <>
            <Btn on={close}>{t("cancel")}</Btn>
            <Btn
              active
              disabled={!name.trim()}
              on={() =>
                run(
                  tag ? t("createTag") : t("createBranch"),
                  tag
                    ? {
                        kind: "tag",
                        force,
                        name,
                        hash: from.hash,
                        message: message.trim() || undefined,
                      }
                    : { kind: "new", name, from: from.hash, stay },
                )
              }
            >
              {tag ? t("createTag") : stay ? t("create") : t("createAndCheckOut")}
            </Btn>
          </>
        }
      >
        <Bar>
          <Btn active={!tag} on={() => tagging(false)}>
            {t("branch")}
          </Btn>
          <Btn active={tag} on={() => tagging(true)}>
            {t("tags")}
          </Btn>
          <Label grow>
            {t("base") + " "}
            {short(from.hash)}
          </Label>
        </Bar>
        <Field value={name} set={set} hint={tag ? t("tagName") : t("newBranchName")} />
        {tag && (
          <Check value={force} set={replace}>
            {t("replaceTag")}
          </Check>
        )}
        {tag ? (
          <Field multi value={message} set={write} hint={t("annotationBlankForLightweightTag")} />
        ) : (
          <Check value={!stay} set={(v) => keep(!v)}>
            {t("checkOutNewBranch")}
          </Check>
        )}
      </Dialog>
    );
  }
  if (!b) return null;
  const local = b.ref.startsWith("refs/heads/"),
    isTag = b.ref.startsWith("refs/tags/"),
    current = local && b.name === r.current;
  const ref = b.ref,
    here = { name: r.current, hash: r.head };
  const upstream = refs?.remotes?.find((x) => b.name.startsWith(x.name + "/"));
  return (
    <Dialog
      title={b.name + "   ·   " + short(b.hash)}
      close={close}
      back={() => show({ kind: "refs", target: "branch" })}
    >
      {!current && (
        <MenuRow
          title={isTag ? t("checkOutTagDetachedHead") : t("checkOut")}
          icon="Check"
          detail={b.upstream || undefined}
          on={() => run(t("checkOut"), { kind: "checkout", ref })}
        />
      )}
      {local && !current && b.upstream && (
        <MenuRow
          icon="Download"
          title={t("checkoutUpdate") + "…"}
          on={() =>
            plan(
              t("checkoutUpdate"),
              { kind: "checkout", ref, update: true },
              b.name + " ← " + b.upstream + " · ff-only",
            )
          }
        />
      )}
      {!local && !isTag && r.tracking.split(" ")[0] === b.name && (
        <MenuRow
          title={t("updateRewritten") + "…"}
          on={() =>
            plan(
              t("updateRewritten"),
              { kind: "syncRewrite", ref, hash: b.hash },
              r.current + " → " + b.name + " · git rebase --onto " + short(b.hash) + " (fork-point)",
            )
          }
        />
      )}
      <MenuRow title={t("newBranchOrTagFrom") + "…"} icon="Plus" on={() => show({ kind: "new", from: b })} />
      <MenuRow title={t("showLog")} icon="History" on={() => desk.history(b)} />
      {!current && (
        <MenuRow
          title={t("compareWithCurrentBranch")}
          detail={r.current}
          icon="GitCompare"
          on={() => desk.compare(here, b)}
        />
      )}
      <MenuRow
        title={t("compareWithLocalWorktree")}
        icon="Files"
        on={() => desk.compare(b, undefined, true)}
      />
      <MenuRow
        title={t("copyName")}
        icon="Copy"
        on={() => {
          void copyText(b.name);
          close();
        }}
      />
      {current ? (
        <Bar wrap>
          <Btn on={() => show({ kind: "pull" })}>{t("update") + "…"}</Btn>
          <Btn on={() => show({ kind: "push" })}>{t("push") + "…"}</Btn>
          {b.upstream && (
            <Btn on={() => plan(t("stopTracking"), { kind: "upstream" }, b.upstream)}>
              {t("stopTracking")}
            </Btn>
          )}
        </Bar>
      ) : (
        <>
          <MenuRow
            icon="GitMerge"
            title={t("mergeInto") + " " + r.current + "…"}
            on={() =>
              plan(
                t("merge"),
                { kind: "merge", ref, mode },
                b.name + " → " + r.current + " · " + (mode ?? t("default")),
              )
            }
          />
          <Strip>
            {([undefined, "ff-only", "no-ff", "no-commit", "squash"] as const).map((x) => (
              <Btn key={x ?? "auto"} active={mode === x} on={() => method(x)}>
                {x ?? t("default")}
              </Btn>
            ))}
          </Strip>
          <MenuRow
            icon="GitBranch"
            title={t("rebase") + " " + r.current + " " + t("ontoThisRevision") + "…"}
            on={() =>
              plan(
                t("rebaseLabel"),
                { kind: "rebase", ref, autoStash: true },
                r.current + " → " + b.name + t("rewritesHistoryAndAutoStashes"),
              )
            }
          />
          {local && (
            <MenuRow
              title={t("checkOutAndRebaseOnto") + "…"}
              on={() =>
                plan(
                  t("checkOutAndRebase"),
                  { kind: "checkout", ref, rebase: true },
                  b.name + " → " + r.current,
                )
              }
            />
          )}
        </>
      )}
      {local ? (
        <>
          <Field hint={t("renameBranchHint")} value={name} set={set} />
          <Bar wrap>
            <Btn disabled={!name} on={() => run(t("rename"), { kind: "rename", name, ref })}>
              {t("rename")}
            </Btn>
            {!current && (
              <>
                <Btn danger on={() => plan(t("deleteMergedBranch"), { kind: "delete", ref }, b.name)}>
                  {t("delete") + "…"}
                </Btn>
                <Btn
                  danger
                  on={() =>
                    plan(
                      t("forceDelete"),
                      { kind: "delete", ref, force: true },
                      t("deleteBranchEvenIfUnmerged") + " " + b.name,
                    )
                  }
                >
                  {t("forceDelete") + "…"}
                </Btn>
              </>
            )}
          </Bar>
        </>
      ) : isTag ? (
        <>
          <Strip>
            {refs?.remotes?.map((x) => (
              <Btn key={x.name} active={remote === x.name} on={() => setRemote(x.name)}>
                {x.name}
              </Btn>
            ))}
          </Strip>
          <Bar wrap>
            <Btn
              disabled={!remote}
              on={() => plan(t("pushTag"), { kind: "tagPush", ref, remote }, b.name + " → " + remote)}
            >
              {t("pushTag") + "…"}
            </Btn>
            <Btn danger on={() => plan(t("deleteLocalTag"), { kind: "tagDelete", ref }, b.name)}>
              {t("deleteLocal") + "…"}
            </Btn>
            <Btn
              danger
              disabled={!remote}
              on={() => plan(t("deleteRemoteTag"), { kind: "tagDelete", ref, remote }, remote + "/" + b.name)}
            >
              {t("deleteRemote") + "…"}
            </Btn>
          </Bar>
        </>
      ) : (
        <>
          <Field hint={t("trackingBranchName")} value={name} set={set} />
          <Bar wrap>
            <Btn disabled={!name} on={() => run(t("checkOut"), { kind: "checkout", ref, local: name })}>
              {t("checkOutAs") + "…"}
            </Btn>
            <Btn on={() => plan(t("setUpstream"), { kind: "upstream", ref }, r.current + " → " + b.name)}>
              {t("trackBranch") + "…"}
            </Btn>
            <Btn on={() => show({ kind: "pull", target: b.name })}>{t("pull") + "…"}</Btn>
            <Btn on={() => show({ kind: "push", target: b.name })}>{t("pushToThisBranch") + "…"}</Btn>
            {upstream && (
              <Btn
                danger
                on={() =>
                  plan(
                    t("deleteRemoteBranch"),
                    {
                      kind: "remoteDelete",
                      hash: b.hash,
                      remote: upstream.name,
                      branch: b.name.slice(upstream.name.length + 1),
                    },
                    b.name,
                  )
                }
              >
                {t("deleteRemote") + "…"}
              </Btn>
            )}
          </Bar>
        </>
      )}
    </Dialog>
  );
}
