import { Platform, type View } from "react-native";

// The desktop timeline follows its bottom edge on resize. The plugin SDK has
// no holdRow API, so watch only the enclosing chat during an explicit expansion.
type ChatScroll = {
  scrollHeight: number;
  clientHeight: number;
  scrollTop: number;
  ownerDocument: {
    defaultView: {
      WheelEvent: new (type: string, options: { deltaY: number }) => unknown;
      Event: new (type: string) => unknown;
    };
  };
  addEventListener(type: string, fn: () => void): void;
  removeEventListener(type: string, fn: () => void): void;
  dispatchEvent(event: unknown): void;
};

export function holdChatPosition(card: View | null) {
  if (Platform.OS !== "web") return;
  const node = card as unknown as { closest?(selector: string): ChatScroll | null } | null;
  const chat = node?.closest?.('[data-testid="agent-chat-scroll"]');
  if (!chat || chat.scrollHeight - chat.clientHeight - chat.scrollTop > 1) return;
  const top = chat.scrollTop;
  const height = chat.scrollHeight;
  const cancelOn = ["wheel", "touchstart", "pointerdown", "keydown"];
  const stop = () => {
    clearTimeout(timer);
    chat.removeEventListener("scroll", restore);
    for (const type of cancelOn) chat.removeEventListener(type, stop);
  };
  const restore = () => {
    if (chat.scrollHeight <= height || chat.scrollTop <= top + 1) return;
    stop();
    // Paseo 0.21 only releases follow mode on upward scroll with wheel intent.
    // Keep both events local to this viewport and restore the exact old offset.
    const win = chat.ownerDocument.defaultView;
    chat.dispatchEvent(new win.WheelEvent("wheel", { deltaY: top - chat.scrollTop }));
    chat.scrollTop = top;
    chat.dispatchEvent(new win.Event("scroll"));
  };
  const timer = setTimeout(stop, 1200);
  chat.addEventListener("scroll", restore);
  for (const type of cancelOn) chat.addEventListener(type, stop);
  return stop;
}
