import { useState } from "react";
import { View, Pressable, TextInput } from "react-native";
import { diffColors, ink, type Mode } from "./diff-colors";
import {
  channels,
  defaultFolderRules,
  folderBackgrounds,
  folderColor,
  folderRule,
  folderTones,
  patterns,
  type FolderRule,
} from "./folder-colors";
import { useSettings, type PluginSurfaceProps } from "@getpaseo/plugin/client";
import { Icon, SettingsAction, SettingsCard, SettingsRow, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import { chatSettings } from "../shared/chat";
import { discovery } from "../shared/discovery";
import { DiffColorsDialog } from "./DiffColors";
import { useLabels } from "./i18n";
import { ScanDepthControl } from "./Repositories";
import { useDockTheme } from "./theme";
import { Theme, Btn, Dialog, Field, Note, Label, fill, mono } from "./ui";

export function DockSettings({ theme: host }: PluginSurfaceProps) {
  const { t } = useLabels();
  const theme = useDockTheme(host);
  const chat = useSettings(chatSettings);
  const scan = useSettings(discovery);
  const colors = useSettings(diffColors);
  const [rules, editRules] = useState<FolderRule[]>();
  const [mode, setMode] = useState<Mode>(theme.mode);
  const [help, toggleHelp] = useState(false);
  const c = theme.colors;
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
        <SettingsAction
          label={t("folderColors")}
          actionLabel={t("edit")}
          disabled={colors.status !== "ready"}
          onPress={() => {
            setMode(theme.mode);
            toggleHelp(false);
            editRules(theme.folderRules);
          }}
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
      {rules && colors.status === "ready" && (
        <Dialog
          title={t("folderColors")}
          width={590}
          close={() => editRules(undefined)}
          actions={
            <>
              <Btn on={() => editRules(defaultFolderRules)}>{t("reset")}</Btn>
              <View style={{ flexGrow: 1 }} />
              <Btn on={() => editRules(undefined)}>{t("cancel")}</Btn>
              <Btn
                primary
                disabled={
                  colors.saving ||
                  rules.some((rule) => !patterns(rule.pattern).length || !folderRule.safeParse(rule).success)
                }
                on={async () => {
                  if (await colors.save({ ...colors.values, folderRules: rules }, colors.revision))
                    editRules(undefined);
                }}
              >
                {t("save")}
              </Btn>
            </>
          }
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            {(["light", "dark"] as const).map((m) => (
              <Btn key={m} compact active={mode === m} on={() => setMode(m)}>
                {t(m)}
              </Btn>
            ))}
            <View style={fill} />
            <Btn
              quiet
              iconOnly
              icon="CircleHelp"
              active={help}
              label={t("folderRuleHint")}
              on={() => toggleHelp(!help)}
            >
              ?
            </Btn>
          </View>
          {help && <Note>{t("folderRuleHint")}</Note>}
          {rules.map((rule, i) => {
            const update = (patch: Partial<FolderRule>) =>
              editRules(rules.map((row, j) => (i === j ? { ...row, ...patch } : row)));
            const move = (to: number) => {
              const next = rules.slice();
              [next[i], next[to]] = [next[to], next[i]];
              editRules(next);
            };
            const color = folderColor(rule, mode);
            const previewInk = ink(color, c.foreground);
            const values = rule[mode] ?? channels(color);
            return (
              <View
                key={i}
                style={{
                  backgroundColor: c.surface1,
                  borderWidth: 1,
                  borderColor: c.border,
                  borderRadius: 11,
                  overflow: "hidden",
                  paddingVertical: 9,
                  gap: 5,
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 10, gap: 6 }}>
                  <View
                    style={{
                      ...fill,
                      backgroundColor: color,
                      borderRadius: 6,
                      paddingHorizontal: 9,
                      height: 32,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 7,
                    }}
                  >
                    <Icon name="FolderOpen" size={15} color={previewInk} />
                    <Label grow bold color={previewInk}>
                      {patterns(rule.pattern)[0] || t("addRule")}
                    </Label>
                    <Label code color={previewInk}>
                      {color}
                    </Label>
                  </View>
                  {i > 0 && (
                    <Btn compact quiet on={() => move(i - 1)}>
                      ↑
                    </Btn>
                  )}
                  {i < rules.length - 1 && (
                    <Btn compact quiet on={() => move(i + 1)}>
                      ↓
                    </Btn>
                  )}
                  <Btn
                    iconOnly
                    quiet
                    icon="Trash2"
                    label={t("remove")}
                    on={() => editRules(rules.filter((_, j) => i !== j))}
                  >
                    {t("remove")}
                  </Btn>
                </View>
                <Field
                  value={rule.pattern}
                  hint="src/test, __tests__, *-test"
                  set={(pattern) => update({ pattern })}
                />
                <View
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                    paddingHorizontal: 10,
                  }}
                >
                  <View style={{ flexDirection: "row", gap: 5, flexWrap: "wrap" }}>
                    {folderTones.map((tone) => {
                      const swatch = folderBackgrounds[mode][tone];
                      const selected = swatch === color;
                      return (
                        <Pressable
                          key={tone}
                          accessibilityRole="button"
                          accessibilityLabel={swatch}
                          accessibilityState={{ selected }}
                          onPress={() => update({ [mode]: channels(swatch) })}
                          style={{
                            width: 26,
                            height: 26,
                            borderRadius: 13,
                            backgroundColor: swatch,
                            justifyContent: "center",
                            alignItems: "center",
                            borderWidth: selected ? 2 : 1,
                            borderColor: selected ? c.link : c.controlBorder,
                          }}
                        >
                          {selected && <Icon name="Check" color={ink(swatch, c.foreground)} size={14} />}
                        </Pressable>
                      );
                    })}
                  </View>
                  <View style={{ flexDirection: "row", gap: 6, direction: "ltr" }}>
                    {["R", "G", "B"].map((channel, j) => {
                      const value = values[j];
                      const invalid = !Number.isInteger(value) || value > 255;
                      return (
                        <View
                          key={channel}
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            borderWidth: 1,
                            borderRadius: 6,
                            backgroundColor: c.input,
                            paddingStart: 7,
                            borderColor: invalid ? c.statusDanger : c.controlBorder,
                          }}
                        >
                          <Label code color={c.foregroundMuted}>
                            {channel}
                          </Label>
                          <TextInput
                            accessibilityLabel={channel + " · " + (i + 1)}
                            keyboardType="number-pad"
                            value={Number.isNaN(value) ? "" : String(value)}
                            onChangeText={(text) => {
                              const next = values.slice();
                              next[j] = /^\d{1,3}$/.test(text) ? Number(text) : NaN;
                              update({ [mode]: next });
                            }}
                            style={{
                              width: 43,
                              minHeight: 30,
                              textAlign: "center",
                              color: c.foreground,
                              fontFamily: mono,
                              fontSize: 13,
                              padding: 3,
                            }}
                          />
                        </View>
                      );
                    })}
                  </View>
                </View>
                {(["light", "dark"] as const).map(
                  (m) =>
                    rule[m]?.some((n) => !Number.isInteger(n) || n > 255) && (
                      <Note key={m} error>
                        {t(m) + " · RGB 0–255"}
                      </Note>
                    ),
                )}
              </View>
            );
          })}
          <Btn icon="Plus" on={() => editRules([...rules, { pattern: "", tone: "link" }])}>
            {t("addRule")}
          </Btn>
          {colors.saveError && <Note error>{colors.saveError}</Note>}
        </Dialog>
      )}
      {appearance && <DiffColorsDialog close={() => open(false)} />}
    </Theme.Provider>
  );
}
