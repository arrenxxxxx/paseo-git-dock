import { useRpc, useSettings, type SettingsState } from "@getpaseo/plugin/client";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import { scan } from "../shared/api";
import { defaultDepth, discovery, scanDepth } from "../shared/discovery";
import { useLabels } from "./i18n";
import { Btn, Check, Label, Note } from "./ui";

type Settings = SettingsState<typeof discovery.schema>;

export function useRepositories(workspaceId: string, enabled = true) {
  const settings = useSettings(discovery);
  const depth = settings.status === "ready" ? scanDepth(settings.values, workspaceId) : defaultDepth;
  const read = useRpc(scan);
  const list = useQuery({
    queryKey: ["git-dock", workspaceId, depth],
    queryFn: () => read({ workspaceId }),
    enabled: enabled && settings.status !== "loading",
    placeholderData: (previous, query) => (query?.queryKey[1] === workspaceId ? previous : undefined),
    retry: false,
    refetchOnWindowFocus: false,
  });
  return { list, settings, depth };
}

export function ScanDepthControl({
  settings,
  workspaceId,
  close,
}: {
  settings: Settings;
  workspaceId?: string;
  close?: () => void;
}) {
  const { t } = useLabels();
  if (settings.status === "loading") return <Note>{t("loading")}</Note>;
  if (settings.status !== "ready") {
    return (
      <View>
        <Note error>{settings.error}</Note>
        <Btn on={() => void settings.reload()}>{t("refresh")}</Btn>
      </View>
    );
  }
  return <DepthEditor key={settings.revision} settings={settings} workspaceId={workspaceId} close={close} />;
}

function DepthEditor({
  settings,
  workspaceId,
  close,
}: {
  settings: Extract<Settings, { status: "ready" }>;
  workspaceId?: string;
  close?: () => void;
}) {
  const { t } = useLabels();
  const { values, saving } = settings;
  const initial = workspaceId === undefined ? values.defaultDepth : values.depths[workspaceId];
  const [draft, edit] = useState<number | undefined>(initial);
  const depth = draft ?? values.defaultDepth;
  async function apply() {
    const next = { ...values, depths: { ...values.depths } };
    if (workspaceId === undefined) next.defaultDepth = depth;
    else if (draft === undefined) delete next.depths[workspaceId];
    else next.depths[workspaceId] = draft;
    if (await settings.save(next, settings.revision)) close?.();
  }
  return (
    <View style={{ gap: 8 }}>
      {workspaceId !== undefined && (
        <Check value={draft === undefined} set={(inherit) => edit(inherit ? undefined : depth)}>
          {t("useDefaultDepth")} · {values.defaultDepth}
        </Check>
      )}
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <Btn disabled={saving || !depth} on={() => edit(depth - 1)}>
          −
        </Btn>
        <Label title bold>
          {depth}
        </Label>
        <Btn disabled={saving} on={() => edit(depth + 1)}>
          +
        </Btn>
        {close && <Btn on={close}>{t("cancel")}</Btn>}
        <Btn primary disabled={saving || draft === initial} on={apply}>
          {t("apply")}
        </Btn>
      </View>
      {settings.saveError && <Note error>{settings.saveError}</Note>}
    </View>
  );
}
