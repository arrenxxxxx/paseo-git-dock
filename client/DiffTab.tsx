import { useLabels } from "./i18n";
import { useRpc, type PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { z } from "zod";
import { patch, scan, type Range } from "../shared/api";
import { useBlockActions } from "./BlockActions";
import { Diff } from "./Diff";
import { Theme, Bar, Strip, Btn, Label, Note, fill } from "./ui";

// Paseo restores tab parameters as a flat record. Keep hashes rather than mutable branch names.
export const diffParams = z.object({
  repo: z.string().min(1),
  path: z.string().min(1),
  side: z.enum(["working", "staged", "commit", "tips", "fork", "local", "stash"]),
  from: z.string().optional(),
  to: z.string().optional(),
});
type Params = z.infer<typeof diffParams>;
export function diffTarget(repo: string, path: string, indexed: boolean, range?: Range): Params {
  if (range && range.mode !== "compare") return { repo, path, side: range.mode, to: range.hash };
  if (range?.mode === "compare")
    return {
      repo,
      path,
      side: range.fork ? "fork" : "tips",
      from: range.left,
      to: range.right,
    };
  return { repo, path, side: indexed ? "staged" : "working" };
}

export function DiffTab({
  params,
  workspaceId,
  tab,
  theme,
  revision,
  layout,
}: PluginWorkspacePanelProps<Params>) {
  const { t } = useLabels();

  const { repo, path, side, from, to } = params;
  const read = useRpc(patch);
  const readRepos = useRpc(scan);
  const editable = side === "working" || side === "staged" || side === "local";
  const repos = useQuery({
    queryKey: ["git-desk", workspaceId],
    queryFn: () => readRepos({ workspaceId }),
    enabled: editable,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const blocks = useBlockActions(workspaceId, repos.data?.find((r) => r.repo === repo), false, theme.colors, JSON.stringify(params));
  const [width, setWidth] = useState(0);
  const { setTitle } = tab;
  useEffect(() => {
    setTitle("Diff · " + path.split("/").pop());
  }, [path, setTitle]);
  const range: Range | undefined =
    side === "commit" || side === "local" || side === "stash"
      ? { mode: side, hash: to! }
      : side === "tips" || side === "fork"
        ? { mode: "compare", left: from!, right: to!, fork: side === "fork" }
        : undefined;
  const result = useQuery({
    queryKey: ["git-desk-tab", workspaceId, params, revision],
    queryFn: () => read({ workspaceId, repo, path, staged: side === "staged", range }),
    retry: false,
  });
  const label =
    side === "working"
      ? t("unstaged")
      : side === "staged"
        ? t("staged")
        : side === "commit" || side === "local" || side === "stash"
          ? to?.slice(0, 8)
          : from?.slice(0, 8) + (side === "fork" ? "..." : "..") + to?.slice(0, 8);
  return (
    <Theme.Provider value={theme}>
      <View
        style={{ ...fill, backgroundColor: theme.colors.surface0 }}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      >
        <Bar>
          <Label grow>
            {repo} · {label}
          </Label>
          <Btn icon="RefreshCw" disabled={result.isFetching} on={() => {
            void result.refetch();
            if (editable) void repos.refetch();
          }}>
            {t("refresh")}
          </Btn>
        </Bar>
        {editable && blocks.controls && <Strip>{blocks.controls}</Strip>}
        {result.error ? (
          <Note error>{result.error.message}</Note>
        ) : result.data ? (
          <Diff
            key={JSON.stringify(params)}
            text={result.data.text}
            path={path}
            arrows={editable ? blocks.arrows(path, result.data, side === "staged", range) : undefined}
            narrow={layout.compact || (width > 0 && width < 700)}
          />
        ) : (
          <Note>{t("loadingDiff") + "…"}</Note>
        )}
        {editable && blocks.bar}
      </View>
    </Theme.Provider>
  );
}
