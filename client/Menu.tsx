import { useRef, type ReactNode } from "react";
import { Modal, Pressable, View, useWindowDimensions } from "react-native";
import { ScrollView } from "@getpaseo/plugin/client/ui";
import { useLabels } from "./i18n";
import { Bar, Btn, Label, fill, useColors } from "./ui";

export type Anchor = { x: number; y: number; width?: number; height?: number };

// Read the position at click time, including any horizontal toolbar scrolling.
export function openAt(view: View | null, open: (anchor: Anchor) => void) {
  if (!view?.measureInWindow) return open({ x: 8, y: 44 });
  view.measureInWindow((x, y, width, height) => open({ x, y, width, height }));
}

export function MenuButton({
  on,
  children,
  icon,
  label,
  iconOnly,
  quiet,
  expand,
}: {
  on: (anchor: Anchor) => void;
  children: ReactNode;
  icon?: string;
  label?: string;
  iconOnly?: boolean;
  quiet?: boolean;
  expand?: boolean;
}) {
  const ref = useRef<View>(null);
  return (
    <View ref={ref} collapsable={false} style={expand ? { ...fill, maxWidth: 360 } : undefined}>
      <Btn
        icon={icon}
        label={label}
        compact={iconOnly && !quiet}
        quiet={quiet}
        iconOnly={iconOnly}
        multiline={expand}
        on={() => openAt(ref.current, on)}
      >
        {children}
      </Btn>
    </View>
  );
}

export function Menu({
  anchor,
  label,
  close,
  children,
  width = 420,
  height = 460,
  list,
  back,
  closeLabel,
}: {
  anchor: Anchor;
  label: string;
  close: () => void;
  children: ReactNode;
  width?: number;
  height?: number;
  list?: boolean;
  back?: () => void;
  closeLabel?: string;
}) {
  const { t, locale } = useLabels();
  const c = useColors();
  const screen = useWindowDimensions();
  const w = Math.min(width, screen.width - 16);
  const x = locale === "ar" ? anchor.x + (anchor.width ?? 0) - w : anchor.x;
  const top = anchor.y + (anchor.height ?? 0) + 4;
  const below = screen.height - top - 8;
  const above = anchor.y - 12;
  const flip = below < height && above > below;
  const h = Math.min(height, Math.max(0, flip ? above : below));
  return (
    <Modal transparent visible animationType="none" onRequestClose={close}>
      <View style={{ ...fill, direction: "ltr" }}>
        <Pressable
          accessibilityLabel={closeLabel ?? t("closeDialog")}
          onPress={close}
          style={{ position: "absolute", inset: 0 }}
        />
        <View
          accessibilityRole="menu"
          accessibilityLabel={label}
          style={{
            position: "absolute",
            direction: locale === "ar" ? "rtl" : "ltr",
            left: Math.max(8, Math.min(x, screen.width - w - 8)),
            ...(flip ? { bottom: screen.height - anchor.y + 4 } : { top }),
            width: w,
            maxHeight: h,
            height: list ? h : undefined,
            backgroundColor: c.surface0,
            borderColor: c.controlBorder,
            borderWidth: 1,
            borderRadius: 13,
            overflow: "hidden",
            boxShadow: "0 12px 36px rgba(0,0,0,0.24)",
          }}
        >
          {back && (
            <Bar>
              <Btn icon="ChevronLeft" on={back}>
                {t("back")}
              </Btn>
              <Label bold grow>
                {label}
              </Label>
            </Bar>
          )}
          {list ? (
            children
          ) : (
            <ScrollView
              style={{ flexShrink: 1 }}
              contentContainerStyle={{ padding: 5 }}
              keyboardShouldPersistTaps="handled"
            >
              {children}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}
