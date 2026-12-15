import { useRef, useState, type ReactNode } from "react";
import { Platform, Pressable, View, type ViewStyle } from "react-native";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useLabels } from "./i18n";
import { Bar, fill, useColors } from "./ui";

export function LogSplit({
  log,
  title,
  close,
  children,
}: {
  log: ReactNode;
  title?: ReactNode;
  close: () => void;
  children: ReactNode;
}) {
  const { t } = useLabels();
  const c = useColors();
  const [height, measure] = useState(0);
  const [ratio, resize] = useState(0.42);
  const [dragging, drag] = useState(false);
  const start = useRef({ y: 0, size: 0 });
  const total = Math.max(1, height - 10);
  const min = Math.min(150, total * 0.35);
  const max = total - Math.min(190, total * 0.45);
  const clamp = (size: number) => Math.max(min, Math.min(max, size));
  const size = clamp(total * ratio);
  const adjust = (value: number) => resize(clamp(value) / total);

  return (
    <View style={fill} onLayout={(e) => measure(e.nativeEvent.layout.height)}>
      {log}
      {!!title && !!log && (
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={t("resizeCommitDetails")}
          accessibilityValue={{ min: Math.round(min), max: Math.round(max), now: Math.round(size) }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(e) => adjust(size + (e.nativeEvent.actionName === "increment" ? 32 : -32))}
          onStartShouldSetResponder={() => true}
          onResponderGrant={(e) => {
            start.current = { y: e.nativeEvent.pageY, size };
            drag(true);
          }}
          onResponderMove={(e) => adjust(start.current.size + start.current.y - e.nativeEvent.pageY)}
          onResponderTerminationRequest={() => false}
          onResponderRelease={() => drag(false)}
          onResponderTerminate={() => drag(false)}
          style={
            {
              height: 10,
              justifyContent: "center",
              alignItems: "center",
              backgroundColor: c.surface1,
              ...(Platform.OS === "web"
                ? { cursor: "row-resize", touchAction: "none", userSelect: "none" }
                : {}),
            } as ViewStyle
          }
        >
          <View
            style={{
              position: "absolute",
              height: 1,
              width: "100%",
              backgroundColor: dragging ? c.link : c.border,
            }}
          />
          <View
            style={{
              height: 4,
              width: 42,
              borderRadius: 2,
              backgroundColor: dragging ? c.link : c.foregroundMuted,
            }}
          />
        </View>
      )}
      {!!title && (
        <View style={log ? { height: height ? size : "42%" } : fill}>
          <Bar>
            {title}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("closeCommitDetails")}
              onPress={close}
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
                padding: 7,
                borderRadius: 5,
                backgroundColor: pressed || hovered ? c.surface2 : undefined,
              })}
            >
              <Icon name="X" size={16} color={c.foreground} />
            </Pressable>
          </Bar>
          {children}
        </View>
      )}
    </View>
  );
}
