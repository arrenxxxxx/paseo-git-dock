import { useState } from "react";
import { useSettings, type PluginSurfaceProps } from "@getpaseo/plugin/client";
import { SettingsAction, SettingsCard, SettingsRow, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import { chatSettings } from "../shared/chat";
import { discovery } from "../shared/discovery";
import { DiffColorsDialog } from "./DiffColors";
import { useLabels } from "./i18n";
import { ScanDepthControl } from "./Repositories";
import { useDockTheme } from "./theme";
import { Theme } from "./ui";

export function DockSettings({ theme: host }: PluginSurfaceProps) {
  const { t } = useLabels();
  const theme = useDockTheme(host);
  const chat = useSettings(chatSettings);
  const scan = useSettings(discovery);
  const [appearance, open] = useState(false);
  return (
    <Theme.Provider value={theme}>
      <SettingsCard>
        <SettingsAction
          label={t("layout") + " · " + t("diffColors")}
          actionLabel={t("edit")}
          hint={t(theme.spacious ? "spacious" : "compact")}
          onPress={() => open(true)}
        />
        <SettingsSwitch
          label={t("chatDiff")}
          hint={t("chatHint")}
          disabled={chat.status !== "ready" || chat.saving}
          value={chat.status === "ready" && chat.values.enabled}
          error={chat.saveError ?? (chat.status === "error" || chat.status === "invalid" ? chat.error : null)}
          onValueChange={(enabled) => {
            if (chat.status === "ready") void chat.save({ enabled }, chat.revision);
          }}
        />
        <SettingsRow label={t("defaultScanDepth")} hint={t("defaultScanDepthHint")}>
          <ScanDepthControl settings={scan} />
        </SettingsRow>
      </SettingsCard>
      {appearance && <DiffColorsDialog close={() => open(false)} />}
    </Theme.Provider>
  );
}
