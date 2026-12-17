import { useRpc, useSettings, type SettingsState } from "@getpaseo/plugin/client";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import { scan } from "../shared/api";
import { defaultDepth, discovery } from "../shared/discovery";
import { useLabels } from "./i18n";
import { Btn, Dialog, Label, Note } from "./ui";

type Settings = SettingsState<typeof discovery.schema>;

export function useRepositories(workspaceId: string, enabled = true) {
  const settings = useSettings(discovery);
  const depth =
    settings.status === "ready" ? (settings.values.depths[workspaceId] ?? defaultDepth) : defaultDepth;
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

export function ScanButton({
  workspaceId,
  settings,
  depth,
  iconOnly,
}: {
  workspaceId: string;
  settings: Settings;
  depth: number;
  iconOnly?: boolean;
}) {
  const { t } = useLabels();
  const [draft, edit] = useState<{ value: number; revision: string }>();
  const close = () => edit(undefined);
  return (
    <>
      <Btn
        icon="FolderSearch"
        iconOnly={iconOnly}
        disabled={settings.status === "loading"}
        on={() => edit({ value: depth, revision: settings.status === "ready" ? settings.revision : "" })}
      >
        {t("scanDepth")}
      </Btn>
      {draft && settings.status === "ready" && (
        <Dialog
          title={t("scanDepth")}
          close={close}
          actions={
            <>
              <Btn on={close}>{t("cancel")}</Btn>
              <Btn
                primary
                disabled={settings.saving}
                on={async () => {
                  const depths = { ...settings.values.depths, [workspaceId]: draft.value };
                  if (await settings.save({ depths }, draft.revision)) close();
                }}
              >
                {t("apply")}
              </Btn>
            </>
          }
        >
          <Note>{t("scanDepthHint")}</Note>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 16 }}>
            <Btn disabled={!draft.value} on={() => edit({ ...draft, value: draft.value - 1 })}>
              −
            </Btn>
            <Label title bold>
              {draft.value}
            </Label>
            <Btn on={() => edit({ ...draft, value: draft.value + 1 })}>+</Btn>
            <Btn on={() => edit({ ...draft, value: defaultDepth })}>{t("reset")}</Btn>
          </View>
          {settings.saveError && <Note error>{settings.saveError}</Note>}
        </Dialog>
      )}
      {draft && (settings.status === "error" || settings.status === "invalid") && (
        <Dialog
          title={t("scanDepth")}
          close={close}
          actions={
            <Btn
              on={() => {
                close();
                void settings.reload();
              }}
            >
              {t("refresh")}
            </Btn>
          }
        >
          <Note error>{settings.error}</Note>
        </Dialog>
      )}
    </>
  );
}
