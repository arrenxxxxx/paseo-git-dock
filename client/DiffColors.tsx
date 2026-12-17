import { useContext, useState } from "react";
import { View, Pressable } from "react-native";
import { useSettings, type SettingsState } from "@getpaseo/plugin/client";
import { Theme, Bar, Btn, Dialog, Field, Label, Note, Tab, fill, controlStyle } from "./ui";
import { presetNames, presets } from "./presets";
import { CodeRow } from "./Diff";
import { splitPatch } from "./diff-model";
import { useLabels } from "./i18n";
import {
  colorModes,
  defaults,
  diffColors,
  dockColors,
  hex,
  themeMode,
  updateDiff,
  type Palette,
} from "./diff-colors";

type Settings = SettingsState<typeof diffColors.schema>;
const keys = Object.keys(defaults.light) as (keyof Palette)[];
const example = splitPatch(
  "@@ -1,4 +1,4 @@\n id = 1;\n-log(id);\n n = 2;\n-n += 10;\n+n += 20;\n+save(n);",
  true,
).slice(1);

export function DiffColorsDialog({ close }: { close: () => void }) {
  const { t } = useLabels();
  const settings = useSettings(diffColors);
  if (settings.status === "ready") return <Editor settings={settings} close={close} />;
  if (settings.status === "loading") {
    return (
      <Dialog title={t("diffColors")} close={close}>
        <Note>{t("loading")}</Note>
      </Dialog>
    );
  }
  return (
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
  );
}

function Editor({
  settings,
  close,
}: {
  settings: Extract<Settings, { status: "ready" }>;
  close: () => void;
}) {
  const { t } = useLabels();
  const theme = useContext(Theme);
  const [revision] = useState(settings.revision);
  const [draft, setDraft] = useState(settings.values);
  const mode = themeMode(theme.hostSurface, draft.mode);
  const c = dockColors(mode, draft);
  const base = presets[draft.preset][mode].diff;
  const [key, select] = useState<keyof Palette>("modified");
  const colors = c.diff;
  const valid = hex.test(colors[key]);
  const palette = { ...colors, [key]: valid ? colors[key] : base[key] };
  function change(value: string) {
    setDraft(updateDiff(draft, mode, { ...colors, [key]: value }));
  }
  const title = t("diffColors") + " · " + t(mode);
  return (
    <Theme.Provider value={{ ...theme, colors: c }}>
      <Dialog
        width={590}
        title={title}
        close={close}
        actions={
          <>
            <Btn disabled={settings.saving} on={() => setDraft(updateDiff(draft, mode, base))}>
              {t("reset")} · {t(mode)}
            </Btn>
            <View style={{ flexGrow: 1 }} />
            <Btn on={close}>{t("cancel")}</Btn>
            <Btn
              primary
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
          <Label bold>{t("layout")}</Label>
          {(["compact", "spacious"] as const).map((layout) => (
            <Btn
              key={layout}
              active={draft.layout === layout}
              icon={layout === "compact" ? "FolderTree" : "ListChecks"}
              on={() => setDraft({ ...draft, layout })}
            >
              {t(layout)}
            </Btn>
          ))}
        </Bar>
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
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
          {presetNames.map((name) => {
            const sample = presets[name][mode];
            const selected = draft.preset === name;
            return (
              <Pressable
                key={name}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                disabled={!valid || settings.saving}
                onPress={() => setDraft({ ...draft, preset: name })}
                style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
                  flexBasis: "30%",
                  flexGrow: 1,
                  minWidth: 126,
                  padding: selected ? 8 : 9,
                  gap: 7,
                  borderRadius: 9,
                  borderWidth: selected ? 2 : 1,
                  backgroundColor: sample.surface0,
                  borderColor: selected || pressed || hovered ? sample.primary : sample.controlBorder,
                })}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Label grow bold color={sample.foreground}>
                    {t(name)}
                  </Label>
                  {selected && (
                    <Label bold color={sample.primary}>
                      ✓
                    </Label>
                  )}
                </View>
                <View style={{ flexDirection: "row", gap: 3 }}>
                  {[
                    sample.surface2,
                    sample.primary,
                    sample.violet,
                    sample.statusDanger,
                    sample.foreground,
                  ].map((color) => (
                    <View
                      key={color}
                      style={{ flex: 1, height: 9, borderRadius: 3, backgroundColor: color }}
                    />
                  ))}
                </View>
              </Pressable>
            );
          })}
        </View>
        <View style={{ borderWidth: 1, borderColor: c.border, borderRadius: 5, overflow: "hidden" }}>
          {example.map((pair, i) => (
            <CodeRow key={i} pair={pair} colors={palette} split />
          ))}
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 5, paddingVertical: 5 }}>
          {keys.map((k) => (
            <Pressable
              key={k}
              accessibilityRole="button"
              accessibilityState={{ selected: key === k }}
              disabled={!valid && key !== k}
              onPress={() => select(k)}
              style={(state) => ({
                ...controlStyle(c, state, { active: key === k, disabled: !valid && key !== k }),
                flexDirection: "row",
                alignItems: "center",
                padding: 6,
                gap: 6,
              })}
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
              <Label bold={key === k} color={key === k ? c.link : c.foreground}>
                {t(k)}
              </Label>
            </Pressable>
          ))}
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Label bold>{t(key)}</Label>
          <View style={fill}>
            <Field value={colors[key]} hint="#RRGGBB" set={(value) => change(value.trim())} />
          </View>
          <Btn on={() => change(base[key])}>{t("default")}</Btn>
        </View>
        {!valid && <Note error>{t("invalidColor")}</Note>}
        <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
          {Object.values(base).map((color) => (
            <Pressable
              key={color}
              accessibilityRole="button"
              accessibilityLabel={color}
              accessibilityState={{ selected: colors[key] === color }}
              onPress={() => change(color)}
              style={{
                backgroundColor: color,
                width: 28,
                height: 28,
                borderRadius: 6,
                borderWidth: colors[key] === color ? 2 : 1,
                borderColor: colors[key] === color ? c.link : c.controlBorder,
              }}
            />
          ))}
        </View>
        {settings.saveError && <Note error>{settings.saveError}</Note>}
      </Dialog>
    </Theme.Provider>
  );
}
