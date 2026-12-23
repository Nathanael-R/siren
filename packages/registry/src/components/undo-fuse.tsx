import {
  Canvas,
  PaintStyle,
  Picture,
  Skia,
  StrokeCap,
  createPicture,
  type SkPicture,
} from "@shopify/react-native-skia";
import * as Haptics from "expo-haptics";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import {
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
} from "react-native-reanimated";
import { fusePoint } from "../controls/fuse";
import { shouldReduceMotion } from "../motion";
import type { SoundPlayer } from "../sounds/cues";

export type UndoFuseProps = {
  /** What is about to happen, such as "Sending your reply to Dana". */
  title: string;
  detail?: string;
  /** Shown after the fuse burns out. */
  expiredTitle: string;
  /** Shown after it is undone. */
  undoneTitle: string;
  undoLabel?: string;
  /** Runs once, when nobody stopped it. Do the real work here. */
  onExpire: () => void;
  onUndo: () => void;
  durationMs?: number;
  /** People using a screen reader need longer to find the button. */
  screenReaderDurationMs?: number;
  /** From `useInterfaceSounds`. */
  sounds?: SoundPlayer;
  backgroundColor?: string;
  textColor?: string;
  fuseColor?: string;
  reducedMotion?: boolean;
  style?: StyleProp<ViewStyle>;
};

const gap = 7;
const outset = 24;
type Ember = { x: number; y: number; vx: number; vy: number; life: number };

export function UndoFuse({
  title,
  detail,
  expiredTitle,
  undoneTitle,
  undoLabel = "Undo",
  onExpire,
  onUndo,
  durationMs = 7_000,
  screenReaderDurationMs = 20_000,
  sounds,
  backgroundColor = "#30406A",
  textColor = "#F3F1EA",
  fuseColor = "#E7C48A",
  reducedMotion,
  style,
}: UndoFuseProps) {
  const systemReducedMotion = useReducedMotion();
  const reduce = shouldReduceMotion(reducedMotion, systemReducedMotion);
  const [state, setState] = useState<"burning" | "expired" | "undone">(
    "burning",
  );
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [length, setLength] = useState<number>();
  const latest = useRef({ onExpire, sounds, title, undoLabel });
  useEffect(() => {
    latest.current = { onExpire, sounds, title, undoLabel };
  });

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isScreenReaderEnabled()
      .catch(() => false)
      .then((reading) => {
        if (!active) return;
        setLength(
          reading ? Math.max(durationMs, screenReaderDurationMs) : durationMs,
        );
        AccessibilityInfo.announceForAccessibility(
          `${latest.current.title}. ${latest.current.undoLabel}`,
        );
      });
    return () => {
      active = false;
    };
    // The time to undo is fixed when the fuse is lit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // A timer decides, never the drawing, so a dropped frame cannot send early.
  useEffect(() => {
    if (state !== "burning" || length === undefined) return;
    const timer = setTimeout(() => {
      setState("expired");
      latest.current.sounds?.play("away");
      latest.current.onExpire();
    }, length);
    return () => clearTimeout(timer);
  }, [length, state]);
  const undo = () => {
    if (state !== "burning") return;
    setState("undone");
    sounds?.play("undo");
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    AccessibilityInfo.announceForAccessibility(undoneTitle);
    onUndo();
  };

  const ink = useMemo(() => {
    const rope = Skia.Paint();
    rope.setAntiAlias(true);
    rope.setStyle(PaintStyle.Stroke);
    rope.setStrokeCap(StrokeCap.Round);
    rope.setStrokeWidth(3.5);
    rope.setColor(Skia.Color(fuseColor));
    const ember = Skia.Paint();
    ember.setAntiAlias(true);
    ember.setStyle(PaintStyle.Stroke);
    ember.setStrokeCap(StrokeCap.Round);
    ember.setStrokeWidth(1.7);
    ember.setColor(Skia.Color("#FFB45A"));
    const flame = Skia.Paint();
    flame.setAntiAlias(true);
    return {
      rope,
      ember,
      flame,
      glow: Skia.Color("#FF9646"),
      hot: Skia.Color("#FFFBE6"),
    };
  }, [fuseColor]);
  const blank = useMemo(() => createPicture(() => {}), []);
  const picture = useSharedValue<SkPicture>(blank);
  const burned = useSharedValue(0);
  const embers = useSharedValue<Ember[]>([]);
  const burning = state === "burning" && length !== undefined;
  const total = length ?? durationMs;
  const width = size.width + gap * 2;
  const height = size.height + gap * 2;
  const loop = useFrameCallback(
    ({ timeSincePreviousFrame, timeSinceFirstFrame }) => {
      const elapsed = timeSincePreviousFrame ?? 16;
      const dt = Math.min(0.05, elapsed / 1000);
      if (burning) burned.set(burned.get() + elapsed);
      const at = Math.min(1, burned.get() / total);
      const tip = fusePoint(at, width, height, 31);
      const live = embers.get().filter((ember) => ember.life > 0);
      if (burning && !reduce && live.length < 40) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 30 + Math.random() * 100;
        live.push({
          x: tip.x,
          y: tip.y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 25,
          life: 0.25 + Math.random() * 0.35,
        });
      }
      const flicker = reduce
        ? 1
        : 0.8 + 0.2 * Math.sin(timeSinceFirstFrame * 0.037);
      picture.set(
        createPicture((canvas) => {
          "worklet";
          canvas.translate(outset - gap, outset - gap);
          const { rope, ember: spark, flame, glow, hot } = ink;
          if (burning) {
            const path = Skia.PathBuilder.Make();
            const steps = Math.ceil((1 - at) * 120) + 1;
            for (let step = 0; step <= steps; step += 1) {
              const { x, y } = fusePoint(
                at + ((1 - at) * step) / steps,
                width,
                height,
                31,
              );
              if (step === 0) path.moveTo(x, y);
              else path.lineTo(x, y);
            }
            canvas.drawPath(path.build(), rope);
            flame.setColor(glow);
            for (const [radius, alpha] of [
              [16, 0.16],
              [10, 0.28],
              [6, 0.6],
            ] as const) {
              flame.setAlphaf(alpha * flicker);
              canvas.drawCircle(tip.x, tip.y, radius * flicker, flame);
            }
            flame.setColor(hot);
            canvas.drawCircle(tip.x, tip.y, 3.4, flame);
          }
          for (const ember of live) {
            const x = ember.x;
            const y = ember.y;
            ember.vy += 190 * dt;
            ember.x += ember.vx * dt;
            ember.y += ember.vy * dt;
            ember.life -= dt;
            spark.setAlphaf(Math.min(1, Math.max(0, ember.life * 2.5)));
            canvas.drawLine(x, y, ember.x, ember.y, spark);
          }
        }),
      );
      embers.set(live);
    },
    false,
  );
  const [cooling, setCooling] = useState(true);
  useEffect(() => {
    if (burning) return;
    // Lets the last embers fall before the drawing stops.
    const timer = setTimeout(() => setCooling(false), 900);
    return () => clearTimeout(timer);
  }, [burning]);
  const drawing = size.width > 0 && (burning || cooling);
  useEffect(() => {
    loop.setActive(drawing);
    return () => loop.setActive(false);
  }, [drawing, loop]);

  return (
    <View style={[styles.root, style]}>
      <View
        onLayout={({ nativeEvent: { layout } }) =>
          setSize({ width: layout.width, height: layout.height })
        }
        style={[styles.card, { backgroundColor }]}
      >
        <View style={styles.words}>
          <Text style={[styles.title, { color: textColor }]}>
            {state === "burning"
              ? title
              : state === "expired"
                ? expiredTitle
                : undoneTitle}
          </Text>
          {detail ? (
            <Text style={[styles.detail, { color: textColor }]}>{detail}</Text>
          ) : null}
        </View>
        {state === "burning" ? (
          <Pressable
            accessibilityRole="button"
            onPress={undo}
            hitSlop={8}
            style={({ pressed }) => [
              styles.undo,
              { backgroundColor: textColor },
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.undoText, { color: backgroundColor }]}>
              {undoLabel}
            </Text>
          </Pressable>
        ) : null}
      </View>
      <View pointerEvents="none" style={styles.canvas}>
        <Canvas style={styles.fill}>
          <Picture picture={picture} />
        </Canvas>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { margin: gap },
  card: {
    minHeight: 88,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 14,
    padding: 20,
    borderRadius: 24,
  },
  words: { flex: 1, gap: 3 },
  title: { fontSize: 17, fontWeight: "600" },
  detail: { fontSize: 15, opacity: 0.8 },
  undo: {
    minHeight: 48,
    paddingHorizontal: 20,
    justifyContent: "center",
    borderRadius: 24,
  },
  undoText: { fontSize: 16, fontWeight: "600" },
  pressed: { opacity: 0.7 },
  canvas: { position: "absolute", inset: -outset },
  fill: { flex: 1 },
});
