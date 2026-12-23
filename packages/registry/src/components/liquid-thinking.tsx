import { memo, useMemo } from "react";
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import {
  LiquidCanvas,
  liquidDefaults,
  type LiquidStyleProps,
} from "../liquid/liquid-canvas";
import type { LiquidScene } from "../liquid/simulation";
import { shouldReduceMotion } from "../motion";

export type LiquidThinkingProps = LiquidStyleProps & {
  /** How hard the model is working, from 0 to 1. Rougher when higher. */
  energy?: number;
  /** Pass an empty string to show only the wave. */
  label?: string;
  /** Length of the wave. */
  width?: number;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/** Room above and below the wave for drops that leap from it. */
const outset = 22;
const rowHeight = 44;

export const LiquidThinking = memo(function LiquidThinking({
  energy = 0.55,
  label = "Thinking",
  width = 150,
  tint = liquidDefaults.tint,
  clarity = liquidDefaults.clarity,
  thickness = liquidDefaults.thickness,
  backgroundColor = liquidDefaults.backgroundColor,
  textColor = liquidDefaults.textColor,
  tilt = true,
  paused = false,
  reducedMotion,
  accessibilityLabel,
  style,
}: LiquidThinkingProps) {
  const systemReducedMotion = useReducedMotion();
  const reduce = shouldReduceMotion(reducedMotion, systemReducedMotion);
  const length = Math.max(60, width);
  const scene = useMemo<LiquidScene>(
    () => ({
      phase: "thinking",
      energy,
      thickness,
      reducedMotion: reduce,
      wave: { x: outset, y: outset + rowHeight / 2, width: length },
      approved: false,
      holdDurationMs: 0,
    }),
    [energy, length, reduce, thickness],
  );
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel ?? (label || "Thinking")}
      accessibilityState={{ busy: true }}
      style={[styles.row, style]}
    >
      <View style={{ width: length, height: rowHeight }}>
        <LiquidCanvas
          scene={scene}
          tint={tint}
          clarity={clarity}
          backgroundColor={backgroundColor}
          textColor={textColor}
          tilt={tilt}
          paused={paused}
          style={styles.canvas}
        />
      </View>
      {label ? (
        <Text style={[styles.label, { color: textColor }]}>{label}</Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 18,
  },
  canvas: { top: -outset, right: -outset, bottom: -outset, left: -outset },
  label: { flexShrink: 1, fontSize: 16, opacity: 0.66 },
});
