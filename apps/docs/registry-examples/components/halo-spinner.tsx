import type { Uniforms } from "@shopify/react-native-skia";
import { memo, useEffect, useMemo } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import {
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { ShaderView, rgb } from "../light/shader-view";
import { useClock } from "../light/use-clock";
import { haloShader } from "../loaders/halo-shader";
import { shouldReduceMotion, sirenEaseOut } from "../motion";

export type HaloSpinnerProps = {
  /** Diameter of the ring. */
  size?: number;
  status?: "busy" | "done";
  /** Four colors that flow around the ring. */
  colors?: readonly [string, string, string, string];
  doneColor?: string;
  paused?: boolean;
  reducedMotion?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

const light = ["#FFC25C", "#FF7A61", "#80C2FF", "#80E6DB"] as const;

export const HaloSpinner = memo(function HaloSpinner({
  size = 40,
  status = "busy",
  colors = light,
  doneColor = "#5FD6A8",
  paused = false,
  reducedMotion,
  accessibilityLabel,
  style,
}: HaloSpinnerProps) {
  const systemReducedMotion = useReducedMotion();
  const reduce = shouldReduceMotion(reducedMotion, systemReducedMotion);
  const time = useClock(!paused, reduce ? 0.25 : 1);
  const done = useSharedValue(status === "done" ? 1 : 0);
  useEffect(() => {
    done.set(
      withTiming(status === "done" ? 1 : 0, {
        duration: reduce ? 0 : 620,
        easing: sirenEaseOut,
      }),
    );
  }, [done, reduce, status]);
  // Room for the glow, which fades out before the edge.
  const canvas = size * 1.7;
  const look = useMemo(
    () => ({
      size: [canvas, canvas],
      radius: size / 2,
      stroke: Math.max(2, size * 0.075),
      colors: colors.flatMap(rgb),
      doneColor: rgb(doneColor),
    }),
    [canvas, colors, doneColor, size],
  );
  const uniforms = useDerivedValue<Uniforms>(
    () => ({ time: time.get(), done: done.get(), ...look }),
    [look],
  );
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={
        accessibilityLabel ?? (status === "done" ? "Done" : "Loading")
      }
      accessibilityState={{ busy: status === "busy" }}
      style={[styles.root, { width: size, height: size }, style]}
    >
      <ShaderView
        source={haloShader}
        uniforms={uniforms}
        width={canvas}
        height={canvas}
        style={{ margin: (size - canvas) / 2 }}
      />
    </View>
  );
});

const styles = StyleSheet.create({ root: { overflow: "visible" } });
