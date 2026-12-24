import { Menu, type Anchor } from "./Menu";
import { useLabels } from "./i18n";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRpc } from "@getpaseo/plugin/client";
import { View } from "react-native";
import { inspect, create } from "../shared/api";
import { Dialog, Bar, Strip, Field, Btn, MenuRow, Note, Label, Check } from "./ui";
import { type DockActions, type Popup, short } from "./actions";

export function Init({
  workspaceId,
  done,
  close,
}: {
  workspaceId: string;
  done: (repo: string) => void;
  close: () => void;
}) {
  const { t, feedback } = useLabels();

  const [folder, set] = useState(""),
    [url, address] = useState(""),
    [busy, lock] = useState(false),
    [error, fail] = useState("");
  const init = useRpc(create);
  async function submit() {
    lock(true);
    try {
      await init({
        workspaceId,
        folder: folder || undefined,
        url: url || undefined,
      });
      done(folder || ".");
    } catch (e) {
      fail(feedback(String(e)));
    } finally {
      lock(false);
    }
  }
  return (
    <Dialog
      title={t("getProject")}
      close={close}
      actions={
        <Btn primary disabled={busy || (!!url && !folder)} on={() => void submit()}>
          {busy ? t("working") + "…" : url ? t("clone") : t("initializeGitRepository")}
        </Btn>
      }
    >
      <Field value={url} set={address} hint={t("repositoryUrlBlankToInitialize")} />
      <Field value={folder} set={set} hint={t("newFolderBlankToInitialize")} />
      {error && <Note error>{error}</Note>}
    </Dialog>
  );
}

export function FetchMenu({ dock, anchor }: { dock: DockActions; anchor: Anchor }) {
  const { t } = useLabels();
  const { refs, repo, run, show } = dock;
  const remotes = refs?.remotes ?? [];
  const [selected, select] = useState<string>();
  const [prune, clean] = useState(false);
  const remote =
    selected ?? remotes.find((x) => repo.tracking.startsWith(x.name + "/"))?.name ?? remotes[0]?.name;
  return (
    <Menu anchor={anchor} label={t("fetchOptions")} width={310} height={330} close={() => show()}>
      {remotes.map(({ name }) => (
        <MenuRow
          key={name}
          title={name}
          icon={name === remote ? "Check" : "Globe"}
          active={name === remote}
          on={() => select(name)}
        />
      ))}
      <MenuRow icon="Settings" title={t("manageRemotes") + "…"} on={() => show({ kind: "remotes" })} />
      <MenuRow
        title={t("pruneObsoleteRemoteRefs")}
        icon={prune ? "SquareCheck" : "Square"}
        active={prune}
        on={() => clean(!prune)}
      />
      {refs?.shallow && (
        <MenuRow
          title={t("fetchFullHistory")}
          icon="History"
          disabled={!remote}
          on={() => run(t("fetchFullHistory"), { kind: "fetch", remote, unshallow: true })}
        />
      )}
      <View style={{ padding: 5 }}>
        <Btn
          primary
          icon="Download"
          disabled={!remote}
          on={() => run(t("fetch"), { kind: "fetch", remote, prune })}
        >
          {t("fetch")}
        </Btn>
      </View>
    </Menu>
  );
}

export function Sync({ dock, p }: { dock: DockActions; p: Extract<Popup, { kind: "pull" | "push" }> }) {
  const { t } = useLabels();

  const { repo: r, refs, show, run } = dock;
  const remotes = refs?.remotes ?? [];
  const dest = p.target ?? r.tracking.split(" ")[0];
  const initial = remotes.find((x) => dest.startsWith(x.name + "/"))?.name;
  const [remote, set] = useState(initial ?? remotes[0]?.name ?? ""),
    [branch, name] = useState(initial ? dest.slice(initial.length + 1) : r.current);
  const [force, lease] = useState(false),
    [tags, include] = useState(false),
    [track, link] = useState(!r.tracking),
    [auto, stash] = useState(false);
  const [method, choose] = useState<"ff-only" | "merge" | "rebase">("ff-only");
  const read = useRpc(inspect);
  const push = p.kind === "push",
    title = push ? t("push") : t("pull");
  const target = { remote, branch };
  const outgoing = useQuery({
    queryKey: ["outgoing", dock.scope, r.head, dock.revision, p.hash, remote, branch],
    queryFn: () =>
      read({
        ...dock.scope,
        query: {
          kind: "outgoing",
          hash: p.hash,
          base: refs?.branches.find((x) => x.ref === "refs/remotes/" + remote + "/" + branch)?.hash,
        },
      }),
    enabled: push,
    retry: false,
  });
  const close = () => show();
  const submit = () =>
    run(
      title,
      push
        ? { kind: "push", target, hash: p.hash, force, tags, track }
        : { kind: "pull", target, method, autoStash: auto },
    );
  return (
    <Dialog
      title={title + " · " + r.name}
      close={close}
      width={560}
      actions={
        <>
          <Btn on={close}>{t("cancel")}</Btn>
          <Btn primary danger={force} disabled={!remote || !branch.trim()} on={submit}>
            {force ? t("forcePushWithLease") : title}
          </Btn>
        </>
      }
    >
      <Strip>
        {remotes.map((x) => (
          <Btn key={x.name} active={x.name === remote} on={() => set(x.name)}>
            {x.name}
          </Btn>
        ))}
        <Btn icon="Settings" on={() => show({ kind: "remotes" })}>
          {t("manageRemotes") + "…"}
        </Btn>
      </Strip>
      <Note>
        {push
          ? (p.hash ? short(p.hash) : r.current) + "  →  " + remote + "/" + branch
          : remote + "/" + branch + "  →  " + r.current}
      </Note>
      <Field value={branch} set={name} hint={t("remoteBranchName")} />
      <Strip>
        {refs?.branches
          .filter((x) => x.ref.startsWith("refs/remotes/" + remote + "/") && x.name.includes(branch))
          .slice(0, 10)
          .map((x) => (
            <Btn key={x.ref} on={() => name(x.name.slice(remote.length + 1))}>
              {x.name}
            </Btn>
          ))}
      </Strip>
      {push ? (
        <>
          <Label bold>{t("outgoingCommits")}</Label>
          <Note error={!!outgoing.error}>
            {outgoing.error?.message ??
              (outgoing.data === undefined ? t("reading") + "…" : outgoing.data || t("noNewCommits"))}
          </Note>
          {!p.hash && (
            <Check value={track} set={link}>
              {t("setUpstream")}
            </Check>
          )}
          <Check value={tags} set={include}>
            {t("pushAllTagsToo")}
          </Check>
          <Check value={force} set={lease}>
            {t("forcePushForceWithLease")}
          </Check>
          {force && <Note error>{t("mayOverwriteRemoteCommitsRejected")}</Note>}
        </>
      ) : (
        <>
          <Bar wrap>
            {(["ff-only", "merge", "rebase"] as const).map((x, i) => (
              <Btn key={x} active={x === method} on={() => choose(x)}>
                {[t("fastForwardOnly"), t("merge"), t("rebaseLabel")][i]}
              </Btn>
            ))}
          </Bar>
          <Check value={auto} set={stash}>
            {t("autoStashLocalChanges")}
          </Check>
        </>
      )}
    </Dialog>
  );
}
export function Manage({ dock, trees }: { dock: DockActions; trees: boolean }) {
  const { t } = useLabels();

  const { refs, repo: r, show, plan, run } = dock;
  const [name, set] = useState(""),
    [value, write] = useState(""),
    [old, select] = useState("");
  return (
    <Dialog title={trees ? t("manageWorktrees") : t("remoteTitle")} close={() => show()}>
      {trees ? (
        <>
          {refs?.trees?.map((x) => (
            <View key={x.path}>
              <MenuRow
                title={x.branch || short(x.hash)}
                detail={x.path}
                icon="Folder"
                disabled={!x.repo}
                on={() => x.repo && dock.openTree(x.repo)}
              />
              {x.removable && (
                <Btn
                  danger
                  on={() =>
                    plan(
                      t("removeWorktree"),
                      { kind: "worktreeRemove", folder: x.name, hash: x.hash },
                      x.path + "\n" + t("removeFolderButKeepBranch"),
                    )
                  }
                >
                  {t("remove") + " "}
                  {x.name}…
                </Btn>
              )}
            </View>
          ))}
          <Field value={name} set={set} hint={t("newWorkspaceFolder")} />
          <Field value={value} set={write} hint={t("newBranchBlankToDetach")} />
          <Btn
            primary
            disabled={!name || r.head === "(initial)"}
            on={() =>
              run(t("newWorktree"), {
                kind: "worktreeAdd",
                folder: name,
                hash: r.head,
                name: value || undefined,
              })
            }
          >
            {t("from") + " "}
            {r.current}
            {" " + t("createWorktree")}
          </Btn>
        </>
      ) : (
        <>
          {refs?.remotes?.map((x) => (
            <MenuRow
              key={x.name}
              active={x.name === old}
              title={x.name}
              detail={x.url}
              on={() => {
                select(x.name);
                set(x.name);
                write(x.url);
              }}
            />
          ))}
          <Field value={name} set={set} hint={t("remoteNameEGOrigin")} />
          <Field value={value} set={write} hint={t("sshOrHttpsUrl")} />
          {old ? (
            <Bar wrap>
              <Btn
                on={() => {
                  select("");
                  set("");
                  write("");
                }}
              >
                {t("added")}
              </Btn>
              <Btn
                disabled={!name || name === old}
                on={() => run(t("renameRemote"), { kind: "remoteRename", remote: old, name })}
              >
                {t("rename")}
              </Btn>
              <Btn
                disabled={!value || value.includes("***@")}
                on={() =>
                  run(t("updateRemote"), {
                    kind: "remoteEdit",
                    remote: old,
                    url: value,
                  })
                }
              >
                {t("updateUrl")}
              </Btn>
              <Btn
                danger
                on={() =>
                  plan(
                    t("deleteRemote"),
                    { kind: "remoteRemove", remote: old },
                    t("delete") + " " + old + " " + t("andLocalTrackingRefs"),
                  )
                }
              >
                {t("delete") + "…"}
              </Btn>
            </Bar>
          ) : (
            <Btn
              primary
              disabled={!name || !value}
              on={() => run(t("addRemote"), { kind: "remoteAdd", remote: name, url: value })}
            >
              {t("addRemote")}
            </Btn>
          )}
        </>
      )}
    </Dialog>
  );
}
