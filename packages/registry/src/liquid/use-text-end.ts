import { useCallback, useEffect, useRef, useState } from "react";
import {
  I18nManager,
  Platform,
  type NativeSyntheticEvent,
  type Text,
  type TextLayoutEventData,
} from "react-native";

export type TextEnd = { x: number; y: number; line: number };

/**
 * Reports where streamed text currently ends, relative to its own top left
 * corner, so the liquid can follow it.
 */
export function useTextEnd(text: string) {
  const [end, setEnd] = useState<TextEnd>();
  const ref = useRef<Text>(null);
  const onTextLayout = useCallback(
    ({ nativeEvent: { lines } }: NativeSyntheticEvent<TextLayoutEventData>) => {
      const last = lines[lines.length - 1];
      if (last)
        setEnd({
          x: I18nManager.isRTL ? last.x : last.x + last.width,
          y: last.y + last.height / 2,
          line: lines.length - 1,
        });
    },
    [],
  );
  // React Native Web has no text layout event, so measure the rendered text.
  useEffect(() => {
    if (Platform.OS !== "web" || !text) return;
    const element = ref.current as unknown as Element | null;
    if (!element) return;
    const range = document.createRange();
    range.selectNodeContents(element);
    const boxes = Array.from(range.getClientRects());
    const last = boxes[boxes.length - 1];
    if (!last) return;
    const origin = element.getBoundingClientRect();
    const lines = new Set(boxes.map((box) => Math.round(box.top)));
    setEnd({
      x: last.right - origin.left,
      y: last.top + last.height / 2 - origin.top,
      line: lines.size - 1,
    });
  }, [text]);
  return { ref, onTextLayout, end: text ? end : undefined };
}
