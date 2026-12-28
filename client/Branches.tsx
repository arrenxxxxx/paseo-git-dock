import { type Anchor, Menu, MenuButton } from "./Menu";
import { useLabels } from "./i18n";
import { useState } from "react";
import { Platform, Pressable, View } from "react-native";
import { FlatList, Icon, copyText } from "@getpaseo/plugin/client/ui";
import type { Branch, Operation } from "../shared/api";
import { Dialog, Btn, Bar, Field, Label, Check, MenuRow, Note, fill, useColors, Strip } from "./ui";
import { type DockActions, type Popup, type Choice, short } from "./actions";

const sections = [
  ["refs/heads/", "localBranches"],
  ["refs/remotes/", "remoteBranches"],
  ["refs/tags/", "tags"],
] as const;

type RefRow = { key: string; label: string; depth: number } & (
  { branch: Branch } | { count: number; open: boolean }
);

function LogBranchRow({
  branch, label, inset, active, checkedOut, pick, open,
}: {
  branch: Branch;
  label: string;
  inset: number;
  active: boolean;
  checkedOut: boolean;
  pick: () => void;
  open: (anchor: Anchor) => void;
}) {
  const c = useColors();
  const { t } = useLabels();
  const [hover, setHover] = useState(false);
  const split = label.lastIndexOf("/") + 1;
  return (
    <View
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
      {...{
        onContextMenu(e: React.MouseEvent) {
          e.preventDefault();
          e.stopPropagation();
          open({ x: e.clientX, y: e.clientY });
        },
      }}
      style={{
        marginHorizontal: 5,
        marginVertical: 1,
        flexDirection: "row",
        alignItems: "center",
        borderRadius: 6,
        paddingEnd: 3,
        backgroundColor: active ? c.selected : hover ? c.surface2 : undefined,
      }}
    >
      <Pressable
        accessibilityRole="menuitem"
        accessibilityLabel={branch.name}
        accessibilityState={{ selected: active }}
        onPress={pick}
        onLongPress={(e) => open({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })}
        style={{
          ...fill,
          flexDirection: "row",
          alignItems: "center",
          minHeight: 31,
          paddingStart: inset + 5,
          paddingEnd: 4,
          borderStartWidth: 2,
          borderColor: active ? c.link : "transparent",
        }}
      >
        <View style={{ width: 19 }}>
          {checkedOut && <Icon name="Check" size={14} color={c.link} />}
        </View>
        {!!split && (
          <View style={{ flexShrink: 1, minWidth: 0 }}>
            <Label color={active ? c.link : c.foregroundMuted}>{label.slice(0, split)}</Label>
          </View>
        )}
        <View style={{ maxWidth: "90%" }}>
          <Label bold={active || checkedOut} color={active ? c.link : c.foreground}>
            {label.slice(split)}
          </Label>
        </View>
      </Pressable>
      {(hover || active || Platform.OS !== "web") && (
        <MenuButton quiet iconOnly icon="Ellipsis" label={t("more") + " · " + branch.name} on={open}>
          {t("more")}
        </MenuButton>
      )}
    </View>
  );
}

export function BranchList({
  dock,
  target,
  side = false,
  close,
}: {
  dock: DockActions;
  target: "left" | "right" | "branch" | "log";
  side?: boolean;
  close?: () => void;
}) {
  const { t, locale } = useLabels();

  const { repo, refs, pick, show } = dock;
  const [search, set] = useState(""),
    [collapsed, fold] = useState<string[]>([]),
    [group, toggle] = useState(false),
    [recent, setRecent] = useState(false),
    [stars, setStars] = useState(false);
  const c = useColors();
  const logScope = target === "log";
  const toolStyle = (active: boolean) => logScope ? { compact: true, iconOnly: true, quiet: !active } : {};
  const query = search.trim().toLowerCase();
  const matches = (refs?.branches ?? []).filter(
    (b) => (!stars || dock.favorites.includes(b.ref)) && (b.ref + " " + b.hash).toLowerCase().includes(query),
  );
  const rows: RefRow[] = [];
  // Keep collapse keys independent of translated labels and of other ref namespaces.
  function addGroup(key: string, label: string, items: Branch[], depth: number) {
    const open = !!query || !collapsed.includes(key);
    rows.push({ key, label, depth, count: items.length, open });
    if (!open) return;
    const folders = new Map<string, Branch[]>();
    for (const branch of items) {
      const name = branch.ref.slice(key.length);
      const slash = group ? name.indexOf("/") : -1;
      if (slash < 0) {
        rows.push({ key: branch.ref, label: name, depth: depth + 1, branch });
        continue;
      }
      const folder = name.slice(0, slash);
      if (!folders.has(folder)) folders.set(folder, []);
      folders.get(folder)!.push(branch);
    }
    for (const [folder, children] of [...folders].sort(([a], [b]) => a.localeCompare(b, locale))) {
      addGroup(key + folder + "/", folder, children, depth + 1);
    }
  }
  for (const [prefix, title] of sections) {
    if (recent && title !== "localBranches") continue;
    const items = matches.filter((b) => b.ref.startsWith(prefix));
    if (items.length) addGroup(prefix, t(title), recent ? items.slice(0, 10) : items, 0);
  }
  const current = repo.head !== "(initial)" ? { hash: repo.head, name: repo.current } : undefined;
  return (
    <View
      style={
        side
          ? {
              ...fill,
              width: 248,
              backgroundColor: c.surface1,
              flex: undefined,
              borderRightWidth: 1,
              borderColor: c.border,
            }
          : close
            ? fill
            : { height: 360 }
      }
    >
      <Field
        value={search}
        set={set}
        hint={t("findBranchTagOrHash")}
        autoFocus={!!close && Platform.OS === "web"}
        onEscape={close}
      />
      <Bar wrap={!logScope}>
        {target === "branch" && current && (
          <Btn icon="Plus" on={() => show({ kind: "new", from: current })}>
            {t("newBranch")}
          </Btn>
        )}
        {logScope && (
          <Btn wide compact icon="GitMerge" active={!dock.logTip} on={() => dock.history()}>
            {t("allBranches")}
          </Btn>
        )}
        <Btn {...toolStyle(group)} icon="FolderTree" active={group} on={() => toggle(!group)}>
          {t("byPrefix")}
        </Btn>
        <Btn {...toolStyle(stars)} icon="Star" active={stars} on={() => setStars(!stars)}>
          {t("favorite")}
        </Btn>
        <Btn {...toolStyle(recent)} icon={logScope ? "History" : undefined} active={recent} on={() => setRecent(!recent)}>
          {t("recent")}
        </Btn>
        {target === "branch" && (
          <Btn icon="Download" on={() => dock.run("Fetch", { kind: "fetch" })}>
            {locale === "zh-CN" ? "Fetch" : t("fetch")}
          </Btn>
        )}
      </Bar>
      <FlatList
        data={rows}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(row) => row.key}
        ListEmptyComponent={<Note>{t("noMatchingRefs")}</Note>}
        renderItem={({ item: row }) => {
          const inset = Math.min(row.depth, side ? 4 : 8) * 14;
          if ("count" in row) {
            const root = row.depth === 0;
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={row.label}
                accessibilityState={{ expanded: row.open }}
                disabled={!!query}
                onPress={() =>
                  fold((prev) =>
                    prev.includes(row.key) ? prev.filter((key) => key !== row.key) : [...prev, row.key],
                  )
                }
                style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                  paddingStart: 10 + inset,
                  paddingEnd: 14,
                  minHeight: side ? 31 : root ? 36 : 32,
                  backgroundColor: pressed || hovered ? c.selected : root && !side ? c.surface2 : undefined,
                  ...(side && root && { borderTopWidth: 1, borderColor: c.border }),
                })}
              >
                <Icon name={row.open ? "ChevronDown" : "ChevronRight"} size={14} color={c.foregroundMuted} />
                {!root && (
                  <Icon name={row.open ? "FolderOpen" : "Folder"} size={15} color={c.foregroundMuted} />
                )}
                <Label grow bold={root} color={side && root ? c.foregroundMuted : undefined}>
                  {row.label}
                </Label>
                <Label color={c.foregroundMuted}>{row.count}</Label>
              </Pressable>
            );
          }
          const x = row.branch;
          const openBranch = (anchor: Anchor) => show({ kind: "branch", branch: x, anchor, sidebar: side });
          const checkedOut = x.ref === "refs/heads/" + repo.current;
          const active = target === "log" ? x.ref === dock.logTip?.ref : checkedOut;
          if (side) return (
            <LogBranchRow
              branch={x}
              label={row.label}
              inset={inset - 14}
              active={active}
              checkedOut={checkedOut}
              pick={() => pick(target, x)}
              open={openBranch}
            />
          );
          return (
            <View
              {...(target === "branch"
                ? {
                    onContextMenu(e: React.MouseEvent) {
                      e.preventDefault();
                      e.stopPropagation();
                      openBranch({ x: e.clientX, y: e.clientY });
                    },
                  }
                : {})}
              style={{
                flexDirection: "row",
                alignItems: "center",
                paddingStart: inset,
                paddingEnd: 7,
                gap: 5,
                minHeight: 35,
              }}
            >
              <View style={fill}>
                <MenuRow
                  title={row.label}
                  active={active}
                  icon={checkedOut ? "Check" : x.ref.startsWith("refs/tags/") ? "Tag" : "GitBranch"}
                  detail={x.upstream || short(x.hash)}
                  on={() => pick(target, x)}
                />
              </View>
              <Btn
                compact
                label={t("favorite") + " · " + x.name}
                active={dock.favorites.includes(x.ref)}
                on={() => dock.favorite(x.ref)}
              >
                {dock.favorites.includes(x.ref) ? "★" : "☆"}
              </Btn>
            </View>
          );
        }}
      />
    </View>
  );
}

export function BranchDialog({
  dock,
  p,
}: {
  dock: DockActions;
  p: Extract<Popup, { kind: "branch" | "new" | "refs" }>;
}) {
  const { t } = useLabels();

  const { repo: r, refs, show, run, plan } = dock;
  const close = () => show();
  const b = p.kind === "branch" ? p.branch : undefined;
  const [name, set] = useState(""),
    [message, write] = useState(""),
    [stay, keep] = useState(false),
    [force, replace] = useState(false),
    [tag, tagging] = useState(false);
  const c = useColors();
  const [page, setPage] = useState<"merge" | "rebase" | "manage">();
  const [mode, method] = useState<Extract<Operation, { kind: "merge" }>["mode"]>();
  const [remote, setRemote] = useState(refs?.remotes?.[0]?.name ?? "");
  const merged = refs?.branches.filter((x) => x.merged && x.name !== r.current) ?? [];
  if (p.kind === "refs")
    return (
      <Menu
        list
        anchor={p.anchor}
        width={510}
        height={p.target === "branch" ? 470 : 420}
        label={
          {
            branch: t("gitBranches"),
            left: t("leftRevision"),
            right: t("rightRevision"),
            log: t("logRange"),
          }[p.target]
        }
        close={close}
      >
        <BranchList dock={dock} target={p.target} close={close} />
        {p.target === "branch" && (
          <Bar wrap>
            <Btn on={() => show({ kind: "remotes" })}>{t("manageRemotes")}</Btn>
            <Btn on={() => show({ kind: "worktrees" })}>{t("worktrees")}</Btn>
            {merged.length > 0 && (
              <Btn
                danger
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
      </Menu>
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
              primary
              danger={tag && force}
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
    here = { name: r.current, hash: r.head, ref: "refs/heads/" + r.current };
  const tree = local ? refs?.trees?.find((x) => x.branch === b.name) : undefined;
  const upstream = refs?.remotes?.find((x) => b.name.startsWith(x.name + "/"));
  const label = b.name + "   ·   " + short(b.hash);
  const line = (
    <View style={{ height: 1, backgroundColor: c.border, marginVertical: 5, marginHorizontal: 8 }} />
  );
  const back = page
    ? () => setPage(undefined)
    : p.sidebar
      ? undefined
      : () => show({ kind: "refs", target: "branch", anchor: p.anchor });
  const direction = (from: string, to: string) => (
    <View style={{ paddingHorizontal: 10, paddingVertical: 7, gap: 4 }}>
      <Label wrap color={c.foregroundMuted}>
        {from}
      </Label>
      <Label wrap bold color={c.link}>
        → {to}
      </Label>
    </View>
  );
  const log = (
    <Btn wide icon="History" on={() => dock.history(b)}>
      {t("showLog")}
    </Btn>
  );
  return (
    <Menu anchor={p.anchor} width={390} height={430} label={label} close={close}>
      <View
        style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 6, gap: 7, minHeight: 37 }}
      >
        {back ? (
          <Btn quiet iconOnly icon="ChevronLeft" label={t("back").replace(/^‹\s*/, "")} on={back}>
            {t("back")}
          </Btn>
        ) : (
          <Icon name={isTag ? "Tag" : "GitBranch"} color={c.link} size={16} />
        )}
        <Label bold grow lines={2}>
          {b.name}
        </Label>
        <Label code color={c.foregroundMuted}>
          {short(b.hash)}
        </Label>
        <Btn
          quiet
          iconOnly
          icon="Copy"
          label={t("copyName")}
          on={() => {
            void copyText(b.name);
            close();
          }}
        >
          {t("copyName")}
        </Btn>
      </View>
      {!page ? (
        <>
          <View style={{ flexDirection: "row", gap: 6, padding: 6, flexWrap: "wrap" }}>
            {current ? (
              <>
                <Btn primary icon="Download" on={() => show({ kind: "pull" })}>
                  {t("update") + "…"}
                </Btn>
                <Btn icon="ArrowUpRight" on={() => show({ kind: "push" })}>
                  {t("push") + "…"}
                </Btn>
              </>
            ) : (
              !tree && (
                <Btn
                  primary
                  wide={!isTag}
                  multiline
                  icon="Check"
                  on={() => run(t("checkOut"), { kind: "checkout", ref })}
                >
                  {isTag ? t("checkOutTagDetachedHead") : t("checkOut")}
                </Btn>
              )
            )}
            {log}
          </View>
          {!current && tree && (
            <MenuRow
              title={t("worktrees") + " → " + b.name}
              icon="FolderTree"
              detail={tree.path}
              disabled={!tree.repo}
              on={() => tree.repo && dock.openTree(tree.repo)}
            />
          )}
          {local && !current && !tree && b.upstream && (
            <MenuRow
              icon="Download"
              title={t("checkoutUpdate") + "…"}
              detail={b.upstream}
              on={() =>
                plan(
                  t("checkoutUpdate"),
                  { kind: "checkout", ref, update: true },
                  b.name + " ← " + b.upstream + " · ff-only",
                )
              }
            />
          )}
          {line}
          {!current && (
            <MenuRow
              title={t("compareWithCurrentBranch")}
              detail={r.current}
              icon="GitCompare"
              on={() => dock.compare(here, b)}
            />
          )}
          <MenuRow
            title={t("compareWithLocalWorktree")}
            icon="Files"
            on={() => dock.compare(b, undefined, true)}
          />
          {line}
          <MenuRow
            title={t("newBranchOrTagFrom") + "…"}
            icon="Plus"
            on={() => show({ kind: "new", from: b })}
          />
          {!current && (
            <>
              <MenuRow
                icon="GitMerge"
                title={t("mergeInto").trim() + " " + r.current}
                detail="›"
                on={() => setPage("merge")}
              />
              <MenuRow icon="GitBranch" title={t("rebaseLabel")} detail="›" on={() => setPage("rebase")} />
            </>
          )}
          {line}
          <MenuRow
            icon="Ellipsis"
            title={t("more")}
            detail={
              (local
                ? current
                  ? t("rename")
                  : t("rename") + " · " + t("delete")
                : isTag
                  ? t("tags")
                  : t("remoteBranches")) + "  ›"
            }
            on={() => setPage("manage")}
          />
        </>
      ) : page === "merge" ? (
        <>
          {line}
          {direction(b.name, r.current)}
          {([undefined, "ff-only", "no-ff", "no-commit", "squash"] as const).map((x) => (
            <MenuRow
              key={x ?? "auto"}
              title={x ?? t("default")}
              active={mode === x}
              icon={mode === x ? "Check" : "GitMerge"}
              on={() => method(x)}
            />
          ))}
          <View style={{ padding: 6 }}>
            <Btn
              primary
              icon="GitMerge"
              on={() =>
                plan(
                  t("merge"),
                  { kind: "merge", ref, mode },
                  b.name + " → " + r.current + " · " + (mode ?? t("default")),
                )
              }
            >
              {t("mergeInto").trim() + " " + r.current + "…"}
            </Btn>
          </View>
        </>
      ) : page === "rebase" ? (
        <>
          {line}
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
          {direction(r.current, b.name)}
          {local && !tree && (
            <>
              {line}
              <MenuRow
                icon="GitBranch"
                title={t("checkOutAndRebaseOnto") + "…"}
                on={() =>
                  plan(
                    t("checkOutAndRebase"),
                    { kind: "checkout", ref, rebase: true },
                    b.name + " → " + r.current,
                  )
                }
              />
              {direction(b.name, r.current)}
            </>
          )}
          {!local && !isTag && r.tracking.split(" ")[0] === b.name && (
            <>
              {line}
              <MenuRow
                icon="RefreshCw"
                title={t("updateRewritten") + "…"}
                on={() =>
                  plan(
                    t("updateRewritten"),
                    { kind: "syncRewrite", ref, hash: b.hash },
                    r.current + " → " + b.name + " · git rebase --onto " + short(b.hash) + " (fork-point)",
                  )
                }
              />
            </>
          )}
        </>
      ) : local ? (
        <>
          {line}
          <Field hint={t("renameBranchHint")} value={name} set={set} />
          <MenuRow
            icon="Pencil"
            title={t("rename")}
            disabled={!name.trim() || name === b.name}
            on={() => run(t("rename"), { kind: "rename", name, ref })}
          />
          {current && b.upstream && (
            <MenuRow
              icon="Unlink"
              title={t("stopTracking")}
              detail={b.upstream}
              on={() => plan(t("stopTracking"), { kind: "upstream" }, b.upstream)}
            />
          )}
          {!current && (
            <>
              {line}
              <MenuRow
                icon="Trash2"
                danger
                title={t("delete") + "…"}
                on={() => plan(t("deleteMergedBranch"), { kind: "delete", ref }, b.name)}
              />
              <MenuRow
                icon="TriangleAlert"
                danger
                title={t("forceDelete") + "…"}
                on={() =>
                  plan(
                    t("forceDelete"),
                    { kind: "delete", ref, force: true },
                    t("deleteBranchEvenIfUnmerged") + " " + b.name,
                  )
                }
              />
            </>
          )}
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
          <MenuRow
            icon="ArrowUpRight"
            title={t("pushTag") + "…"}
            disabled={!remote}
            on={() => plan(t("pushTag"), { kind: "tagPush", ref, remote }, b.name + " → " + remote)}
          />
          {line}
          <MenuRow
            icon="Trash2"
            danger
            title={t("deleteLocal") + "…"}
            on={() => plan(t("deleteLocalTag"), { kind: "tagDelete", ref }, b.name)}
          />
          <MenuRow
            icon="Trash2"
            danger
            title={t("deleteRemote") + "…"}
            detail={remote}
            disabled={!remote}
            on={() => plan(t("deleteRemoteTag"), { kind: "tagDelete", ref, remote }, remote + "/" + b.name)}
          />
        </>
      ) : (
        <>
          {line}
          <Field hint={t("trackingBranchName")} value={name} set={set} />
          <MenuRow
            icon="Check"
            title={t("checkOutAs") + "…"}
            disabled={!name.trim()}
            on={() => run(t("checkOut"), { kind: "checkout", ref, local: name })}
          />
          <MenuRow
            icon="Link"
            title={t("trackBranch") + "…"}
            detail={r.current}
            on={() => plan(t("setUpstream"), { kind: "upstream", ref }, r.current + " → " + b.name)}
          />
          {line}
          <MenuRow icon="Download" title={t("pull") + "…"} on={() => show({ kind: "pull", target: b.name })} />
          <MenuRow
            icon="ArrowUpRight"
            title={t("pushToThisBranch") + "…"}
            on={() => show({ kind: "push", target: b.name })}
          />
          {upstream && (
            <>
              {line}
              <MenuRow
                icon="Trash2"
                danger
                title={t("deleteRemote") + "…"}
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
              />
            </>
          )}
        </>
      )}
    </Menu>
  );
}
