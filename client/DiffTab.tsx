import { useRpc, type PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { z } from "zod";
import { patch, type Range } from "../shared/api";
import { Diff } from "./Diff";
import { Theme, Bar, Btn, Label, Note, fill } from "./ui";

// Paseo restores tab parameters as a flat record. Keep hashes rather than mutable branch names.
export const diffParams = z.object({
  repo: z.string().min(1),
  path: z.string().min(1),
  side: z.enum(["working", "staged", "commit", "tips", "fork"]),
  from: z.string().optional(),
  to: z.string().optional(),
});
type Params = z.infer<typeof diffParams>;
export function diffTarget(repo: string, path: string, indexed: boolean, range?: Range): Params {
  if (range?.mode === "commit") return { repo, path, side: "commit", to: range.hash };
  if (range?.mode === "compare")
    return { repo, path, side: range.fork ? "fork" : "tips", from: range.left, to: range.right };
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
  const { repo, path, side, from, to } = params;
  const read = useRpc(patch);
  const [width, setWidth] = useState(0);
  const { setTitle } = tab;
  useEffect(() => {
    setTitle("Diff · " + path.split("/").pop());
  }, [path, setTitle]);
  const range: Range | undefined =
    side === "commit"
      ? { mode: "commit", hash: to! }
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
      ? "未暂存"
      : side === "staged"
        ? "已暂存"
        : side === "commit"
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
          <Btn icon="RefreshCw" disabled={result.isFetching} on={() => void result.refetch()}>
            刷新
          </Btn>
        </Bar>
        {result.error ? (
          <Note error>{result.error.message}</Note>
        ) : result.data ? (
          <Diff
            key={result.data.version}
            text={result.data.text}
            path={path}
            narrow={layout.compact || (width > 0 && width < 700)}
          />
        ) : (
          <Note>加载差异…</Note>
        )}
      </View>
    </Theme.Provider>
  );
}
