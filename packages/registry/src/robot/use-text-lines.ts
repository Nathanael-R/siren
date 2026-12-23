import { useCallback, useEffect, useRef, useState } from "react";
import {
  Platform,
  type NativeSyntheticEvent,
  type Text,
  type TextLayoutEventData,
} from "react-native";

export type TextLine = {
  x: number;
  y: number;
  width: number;
  height: number;
  start: number;
  length: number;
};

/** Finds which characters of `text` each line holds. */
export function withOffsets(
  text: string,
  lines: readonly {
    text: string;
    x: number;
    y: number;
    width: number;
    height: number;
  }[],
): TextLine[] {
  let from = 0;
  return lines.map(({ text: content, x, y, width, height }) => {
    const words = content.trim();
    const found = words ? text.indexOf(words, from) : from;
    const start = found < 0 ? from : found;
    const length = found < 0 ? content.length : words.length;
    from = start + length;
    return { x, y, width, height, start, length };
  });
}

const same = (a: readonly TextLine[], b: readonly TextLine[]) =>
  a.length === b.length &&
  a.every((line, index) => {
    const other = b[index]!;
    return (
      Math.abs(line.x - other.x) < 0.5 &&
      Math.abs(line.y - other.y) < 0.5 &&
      Math.abs(line.width - other.width) < 0.5 &&
      line.start === other.start &&
      line.length === other.length
    );
  });

/** Reports every line of streamed text, relative to its own top left corner. */
export function useTextLines(text: string) {
  const [lines, setLines] = useState<TextLine[]>([]);
  const ref = useRef<Text>(null);
  const latest = useRef(text);
  useEffect(() => {
    latest.current = text;
  });
  const update = useCallback((next: TextLine[]) => {
    // Revealing words restyles the text without moving it.
    setLines((current) => (same(current, next) ? current : next));
  }, []);
  const onTextLayout = useCallback(
    ({ nativeEvent }: NativeSyntheticEvent<TextLayoutEventData>) =>
      update(withOffsets(latest.current, nativeEvent.lines)),
    [update],
  );
  // React Native Web has no text layout event, so measure word by word.
  useEffect(() => {
    if (Platform.OS !== "web" || !text) return;
    const element = ref.current as unknown as Element | null;
    if (element) update(measureOnWeb(element, text));
  }, [text, update]);
  return { ref, onTextLayout, lines: text ? lines : noLines };
}

const noLines: TextLine[] = [];

function measureOnWeb(element: Element, text: string): TextLine[] {
  const origin = element.getBoundingClientRect();
  const nodes: { node: Node; start: number }[] = [];
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let total = 0;
  while (walker.nextNode()) {
    nodes.push({ node: walker.currentNode, start: total });
    total += walker.currentNode.textContent?.length ?? 0;
  }
  const lines: TextLine[] = [];
  for (const { 0: word, index } of text.matchAll(/\S+/g)) {
    const later = nodes.findIndex(({ start }) => start > index);
    const holder = nodes[(later < 0 ? nodes.length : later) - 1];
    if (!holder) continue;
    const range = document.createRange();
    const from = index - holder.start;
    const size = holder.node.textContent?.length ?? 0;
    range.setStart(holder.node, Math.min(from, size));
    range.setEnd(holder.node, Math.min(from + word.length, size));
    const box = range.getBoundingClientRect();
    const last = lines[lines.length - 1];
    const x = box.left - origin.left;
    const y = box.top - origin.top;
    if (last && Math.abs(last.y - y) < box.height / 2) {
      last.width = x + box.width - last.x;
      last.length = index + word.length - last.start;
    } else
      lines.push({
        x,
        y,
        width: box.width,
        height: box.height,
        start: index,
        length: word.length,
      });
  }
  return lines;
}
