import { useContext, useState, type ReactNode } from "react";
import { View, Pressable } from "react-native";
import type { SettingsState } from "@getpaseo/plugin/client";
import { Theme, Bar, Btn, Dialog, Field, Label, Note, Tab, fill, useColors } from "./ui";
import { useLabels } from "./i18n";
import { colorModes, defaults, diffColors, hex, themeMode, type Palette } from "./diff-colors";

type Settings = SettingsState<typeof diffColors.schema>;
const keys = Object.keys(defaults.light) as (keyof Palette)[];
export function ColorButton({
  settings,
  preview,
}: {
  settings: Settings;
  preview: (palette: Palette) => ReactNode;
}) {
  const { t } = useLabels();
  const c = useColors();
  const [opened, open] = useState(false);
  const close = () => open(false);
  return (
    <>
      <Btn color={c.link} icon="Palette" disabled={settings.status === "loading"} on={() => open(true)}>
        {t("diffColors")}
      </Btn>
      {opened && settings.status === "ready" && (
        <Editor settings={settings} close={close} preview={preview} />
      )}
      {opened && (settings.status === "invalid" || settings.status === "error") && (
        <Dialog
          title={t("diffColors")}
          close={close}
          actions={
            <>
              <Btn on={() => void settings.reload()}>{t("refresh")}</Btn>
              {settings.status === "invalid" && <Btn on={() => void settings.reset()}>{t("reset")}</Btn>}
            </>
          }
        >
          <Note error>{settings.saveError ?? settings.error}</Note>
        </Dialog>
      )}
    </>
  );
}

function Editor({
  settings,
  close,
  preview,
}: {
  settings: Extract<Settings, { status: "ready" }>;
  close: () => void;
  preview: (palette: Palette) => ReactNode;
}) {
  const { t } = useLabels();
  const c = useColors();
  const [revision] = useState(settings.revision);
  const [draft, setDraft] = useState(settings.values);
  const mode = themeMode(useContext(Theme).hostSurface, draft.mode);
  const [key, select] = useState<keyof Palette>("modified");
  const colors = draft[mode];
  const valid = hex.test(colors[key]);
  const palette = { ...colors, [key]: valid ? colors[key] : defaults[mode][key] };
  function change(value: string) {
    setDraft({ ...draft, [mode]: { ...colors, [key]: value } });
  }
  const title = t("diffColors") + " · " + t(mode);
  return (
    <Dialog
      width={590}
      title={title}
      close={close}
      actions={
        <>
          <Btn disabled={settings.saving} on={() => setDraft({ ...draft, [mode]: defaults[mode] })}>
            {t("reset")} · {t(mode)}
          </Btn>
          <View style={{ flexGrow: 1 }} />
          <Btn on={close}>{t("cancel")}</Btn>
          <Btn
            active
            disabled={!valid || settings.saving}
            on={async () => {
              if (await settings.save(draft, revision)) close();
            }}
          >
            {t("save")}
          </Btn>
        </>
      }
    >
      <Bar wrap>
        {colorModes.map((m) => (
          <Tab
            key={m}
            active={m === draft.mode}
            on={() => {
              if (valid) setDraft({ ...draft, mode: m });
            }}
          >
            {t(m)}
          </Tab>
        ))}
      </Bar>
      {preview(palette)}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 5, paddingVertical: 5 }}>
        {keys.map((k) => (
          <Pressable
            key={k}
            accessibilityRole="button"
            accessibilityState={{ selected: key === k }}
            disabled={!valid && key !== k}
            onPress={() => select(k)}
            style={{
              flexDirection: "row",
              alignItems: "center",
              borderRadius: 5,
              padding: 6,
              gap: 6,
              borderWidth: 1,
              borderColor: key === k ? c.accent : c.border,
              backgroundColor: key === k ? c.surface2 : c.surface0,
            }}
          >
            <View
              style={{
                width: 17,
                height: 17,
                backgroundColor: palette[k],
                borderRadius: 3,
                borderWidth: 1,
                borderColor: c.border,
              }}
            />
            <Label>{t(k)}</Label>
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Label bold>{t(key)}</Label>
        <View style={fill}>
          <Field value={colors[key]} hint="#RRGGBB" set={(value) => change(value.trim())} />
        </View>
        <Btn on={() => change(defaults[mode][key])}>{t("default")}</Btn>
      </View>
      {!valid && <Note error>{t("invalidColor")}</Note>}
      <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
        {Object.values(defaults[mode]).map((color) => (
          <Pressable
            key={color}
            accessibilityRole="button"
            accessibilityLabel={color}
            onPress={() => change(color)}
            style={{
              backgroundColor: color,
              width: 28,
              height: 28,
              borderRadius: 6,
              borderWidth: colors[key] === color ? 2 : 1,
              borderColor: colors[key] === color ? c.accent : c.border,
            }}
          />
        ))}
      </View>
      {settings.saveError && <Note error>{settings.saveError}</Note>}
    </Dialog>
  );
}
