import { useDockTheme } from "./theme";
import { useLabels } from "./i18n";
import { useRpc, type PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { z } from "zod";
import { useRepositories } from "./Repositories";
import { patch, type Range } from "../shared/api";
import { useBlockActions } from "./BlockActions";
import { Diff } from "./Diff";
import { ScrollView } from "@getpaseo/plugin/client/ui";
import { Theme, Bar, FloatingStatus, Btn, Label, Note, fill } from "./ui";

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
  theme: host,
  revision,
  layout,
}: PluginWorkspacePanelProps<Params>) {
  const { t } = useLabels();
  const theme = useDockTheme(host);

  const { repo, path, side, from, to } = params;
  const read = useRpc(patch);
  const editable = side === "working" || side === "staged" || side === "local";
  const { list: repos, depth } = useRepositories(workspaceId, editable);
  const blocks = useBlockActions(
    workspaceId,
    repos.data?.find((r) => r.repo === repo),
    false,
    theme.colors,
    JSON.stringify(params),
  );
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
    queryKey: ["git-dock-tab", workspaceId, params, revision, depth],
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
          <ScrollView
            horizontal
            style={fill}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ alignItems: "center", gap: 6 }}
          >
            <Label>
              {repo} · {label}
            </Label>
            {editable && blocks.controls}
          </ScrollView>
          <Btn
            icon="RefreshCw"
            disabled={result.isFetching}
            on={() => {
              void result.refetch();
              if (editable) void repos.refetch();
            }}
          >
            {t("refresh")}
          </Btn>
        </Bar>
        {result.error ? (
          <Note error>{result.error.message}</Note>
        ) : result.data ? (
          <Diff
            key={JSON.stringify(params)}
            text={result.data.text}
            base={result.data.base}
            status={side === "working" ? "unstaged" : side === "staged" ? "staged" : undefined}
            path={path}
            arrows={editable ? blocks.arrows(path, result.data, side === "staged", range) : undefined}
            narrow={layout.compact || (width > 0 && width < 700)}
          />
        ) : (
          <Note>{t("loadingDiff") + "…"}</Note>
        )}
        {editable && <FloatingStatus>{blocks.bar}</FloatingStatus>}
      </View>
    </Theme.Provider>
  );
}
