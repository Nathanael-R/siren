import {
  Canvas,
  PaintStyle,
  Picture,
  Skia,
  StrokeCap,
  createPicture,
} from "@shopify/react-native-skia";
import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useMemo, useRef } from "react";
import {
  StyleSheet,
  Text,
  View,
  type AccessibilityActionEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import {
  runOnJS,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import {
  angleBetween,
  dialAngle,
  dialIndex,
  dialSweep,
  pointerAngle,
} from "../controls/dial";
import { useClock } from "../light/use-clock";
import { shouldReduceMotion } from "../motion";
import type { SoundPlayer } from "../sounds/cues";

export type EffortOption = { value: string; label: string; detail?: string };

export type EffortDialProps = {
  /** From least to most effort. Two to seven work best. */
  options: readonly EffortOption[];
  value: string;
  onChange: (value: string) => void;
  size?: number;
  /** From `useInterfaceSounds`. */
  sounds?: SoundPlayer;
  color?: string;
  litColor?: string;
  knobColor?: string;
  disabled?: boolean;
  accessibilityLabel?: string;
  reducedMotion?: boolean;
  style?: StyleProp<ViewStyle>;
};

const tickCount = 24;
const settle = { duration: 420, dampingRatio: 0.52 } as const;

export function EffortDial({
  options,
  value,
  onChange,
  size = 200,
  sounds,
  color = "#14151D",
  litColor = "#F0643C",
  knobColor = "#FFFFFF",
  disabled = false,
  accessibilityLabel = "Thinking effort",
  reducedMotion,
  style,
}: EffortDialProps) {
  const systemReducedMotion = useReducedMotion();
  const reduce = shouldReduceMotion(reducedMotion, systemReducedMotion);
  const count = options.length;
  const index = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  const option = options[index];
  const angle = useSharedValue(dialAngle(index, count));
  const dragging = useSharedValue(false);
  useEffect(() => {
    if (dragging.get()) return;
    const goal = dialAngle(index, count);
    angle.set(reduce ? goal : withSpring(goal, settle));
  }, [angle, count, dragging, index, reduce]);

  const latest = useRef({ index, onChange, options, sounds });
  useEffect(() => {
    latest.current = { index, onChange, options, sounds };
  });
  const choose = useCallback((next: number) => {
    const now = latest.current;
    const picked = now.options[next];
    if (!picked || next === now.index) return;
    // Remember it now: a fast drag can pass two clicks before a render.
    latest.current = { ...now, index: next };
    void Haptics.selectionAsync();
    now.sounds?.play("tick");
    now.onChange(picked.value);
  }, []);

  const raw = useSharedValue(0);
  const pointer = useSharedValue(0);
  const near = useSharedValue(index);
  const gesture = useMemo(() => {
    const half = size / 2;
    const end = dialSweep / 2;
    const tap = Gesture.Tap()
      .enabled(!disabled)
      .onEnd(({ x, y }) => {
        const at = Math.min(
          end,
          Math.max(-end, pointerAngle(x - half, y - half)),
        );
        runOnJS(choose)(dialIndex(at, count));
      });
    const pan = Gesture.Pan()
      .enabled(!disabled)
      // Claims the touch before a surrounding list starts to scroll.
      .minDistance(4)
      .onBegin(({ x, y }) => {
        pointer.set(pointerAngle(x - half, y - half));
      })
      .onStart(() => {
        dragging.set(true);
        raw.set(angle.get());
        near.set(dialIndex(angle.get(), count));
      })
      .onUpdate(({ x, y }) => {
        const now = pointerAngle(x - half, y - half);
        const change = angleBetween(pointer.get(), now);
        pointer.set(now);
        raw.set(Math.min(end + 9, Math.max(-end - 9, raw.get() + change)));
        const next = dialIndex(raw.get(), count);
        // Clings to each click, then lets go.
        const click = dialAngle(next, count);
        angle.set(click + (raw.get() - click) * 0.42);
        if (next !== near.get()) {
          near.set(next);
          runOnJS(choose)(next);
        }
      })
      .onFinalize(() => {
        if (!dragging.get()) return;
        dragging.set(false);
        const rest = dialAngle(near.get(), count);
        angle.set(reduce ? rest : withSpring(rest, settle));
      });
    return Gesture.Exclusive(pan, tap);
  }, [
    angle,
    choose,
    count,
    disabled,
    dragging,
    near,
    pointer,
    raw,
    reduce,
    size,
  ]);

  const clock = useClock(!reduce && !disabled);
  const ink = useMemo(() => {
    const stroke = Skia.Paint();
    stroke.setAntiAlias(true);
    stroke.setStyle(PaintStyle.Stroke);
    stroke.setStrokeCap(StrokeCap.Round);
    const fill = Skia.Paint();
    fill.setAntiAlias(true);
    return {
      stroke,
      fill,
      line: Skia.Color(color),
      lit: Skia.Color(litColor),
      knob: Skia.Color(knobColor),
    };
  }, [color, knobColor, litColor]);
  const picture = useDerivedValue(() => {
    const at = angle.get();
    const time = clock.get();
    const reached = ((at + dialSweep / 2) / dialSweep) * tickCount;
    const effort = count > 1 ? index / (count - 1) : 0;
    return createPicture((canvas) => {
      "worklet";
      const { stroke, fill, line, lit, knob } = ink;
      const unit = size / 200;
      canvas.translate(size / 2, size / 2);
      canvas.scale(unit, unit);
      stroke.setStrokeWidth(5);
      const step = tickCount / Math.max(1, count - 1);
      for (let tick = 0; tick <= tickCount; tick += 1) {
        const turn =
          ((-dialSweep / 2 + (tick * dialSweep) / tickCount) * Math.PI) / 180;
        const on = tick <= reached + 0.3;
        const major = Math.abs(tick / step - Math.round(tick / step)) < 0.01;
        const swell = on
          ? 1 +
            (0.04 + 0.16 * effort) *
              0.5 *
              Math.sin(time * (2 + effort * 6) - tick * 0.55)
          : 1;
        const from = 68 * swell;
        const to = (major ? 91 : 82) * swell;
        stroke.setColor(on ? lit : line);
        stroke.setAlphaf(on ? 1 : 0.24);
        canvas.drawLine(
          Math.sin(turn) * from,
          -Math.cos(turn) * from,
          Math.sin(turn) * to,
          -Math.cos(turn) * to,
          stroke,
        );
      }
      fill.setColor(knob);
      canvas.drawCircle(0, 0, 52, fill);
      stroke.setStrokeWidth(2.5);
      stroke.setColor(line);
      canvas.drawCircle(0, 0, 52, stroke);
      canvas.rotate(at, 0, 0);
      stroke.setStrokeWidth(8);
      canvas.drawLine(0, -41, 0, -29, stroke);
    });
  }, [count, index, ink, size]);

  const onAction = ({ nativeEvent }: AccessibilityActionEvent) => {
    if (disabled) return;
    if (nativeEvent.actionName === "increment") choose(index + 1);
    if (nativeEvent.actionName === "decrement") choose(index - 1);
  };
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{
        text: [option?.label, option?.detail].filter(Boolean).join(", "),
      }}
      accessibilityState={{ disabled }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={onAction}
      style={[styles.root, disabled && styles.disabled, style]}
    >
      <GestureDetector gesture={gesture}>
        <View style={{ width: size, height: size }}>
          <Canvas pointerEvents="none" style={{ width: size, height: size }}>
            <Picture picture={picture} />
          </Canvas>
        </View>
      </GestureDetector>
      <Text style={[styles.label, { color }]}>{option?.label}</Text>
      {option?.detail ? (
        <Text style={[styles.detail, { color }]}>{option.detail}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: "center" },
  disabled: { opacity: 0.5 },
  label: { fontSize: 19, fontWeight: "600" },
  detail: { marginTop: 2, fontSize: 15, opacity: 0.7 },
});
