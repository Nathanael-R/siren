import {
  ImageShader,
  Skia,
  useImage,
  type DataSourceParam,
  type Uniforms,
} from "@shopify/react-native-skia";
import { memo, useEffect, useMemo, useState } from "react";
import {
  View,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import {
  Easing,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { ShaderView, rgb } from "../light/shader-view";
import { useClock } from "../light/use-clock";
import { darkroomShader } from "../loaders/darkroom-shader";
import { shouldReduceMotion } from "../motion";

export type DarkroomImageProps = {
  /** The generated image. Leave it out while there is nothing to show yet. */
  source?: DataSourceParam;
  /** Describes the image to screen readers. */
  alt: string;
  /**
   * Real progress from 0 to 1, when your generator reports it. Otherwise the
   * image develops by itself once it has loaded.
   */
  progress?: number;
  durationMs?: number;
  aspectRatio?: number;
  /** Color of the blank print. */
  paperColor?: string;
  onDeveloped?: () => void;
  onError?: (error: Error) => void;
  reducedMotion?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** How far the print gets before there is an image: only blank paper. */
const waiting = 0;

export const DarkroomImage = memo(function DarkroomImage({
  source,
  alt,
  progress,
  durationMs = 5_000,
  aspectRatio = 4 / 3,
  paperColor = "#F7EDDB",
  onDeveloped,
  onError,
  reducedMotion,
  style,
}: DarkroomImageProps) {
  const systemReducedMotion = useReducedMotion();
  const reduce = shouldReduceMotion(reducedMotion, systemReducedMotion);
  const image = useImage(source ?? null, onError);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [developed, setDeveloped] = useState(false);
  const goal = image ? Math.min(1, Math.max(0, progress ?? 1)) : waiting;
  const shown = useSharedValue(0);
  useEffect(() => {
    const duration = reduce ? 0 : progress === undefined ? durationMs : 420;
    shown.set(
      withTiming(goal, { duration, easing: Easing.inOut(Easing.quad) }),
    );
    if (goal < 1) return;
    const timer = setTimeout(() => setDeveloped(true), duration);
    return () => {
      clearTimeout(timer);
      setDeveloped(false);
    };
  }, [durationMs, goal, progress, reduce, shown]);
  useEffect(() => {
    if (developed) onDeveloped?.();
    // Only the moment it finishes matters, not a new callback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [developed]);

  const time = useClock(!developed && !reduce);
  const touch = useSharedValue({ x: 0, y: 0 });
  const stirredAt = useSharedValue(-10);
  // Watches touches without claiming them, so the page still scrolls.
  const stir = ({ nativeEvent }: GestureResponderEvent) => {
    if (reduce || developed) return;
    touch.set({ x: nativeEvent.locationX, y: nativeEvent.locationY });
    stirredAt.set(time.get());
  };
  const look = useMemo(
    () => ({ size: [size.width, size.height], paper: rgb(paperColor) }),
    [paperColor, size],
  );
  const ready = image ? 1 : 0;
  const uniforms = useDerivedValue<Uniforms>(() => {
    const { x, y } = touch.get();
    return {
      time: time.get(),
      progress: shown.get(),
      ready,
      touch: [x, y],
      ripple: Math.exp(-Math.max(0, time.get() - stirredAt.get()) * 1.9),
      ...look,
    };
  }, [look, ready]);
  const blank = useMemo(
    () => Skia.Surface.Make(1, 1)?.makeImageSnapshot() ?? null,
    [],
  );
  const print = image ?? blank;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={alt}
      accessibilityState={{ busy: !developed }}
      onLayout={({ nativeEvent: { layout } }) =>
        setSize({ width: layout.width, height: layout.height })
      }
      onTouchStart={stir}
      onTouchMove={stir}
      style={[{ aspectRatio, backgroundColor: paperColor }, style]}
    >
      {print ? (
        <ShaderView
          source={darkroomShader}
          uniforms={uniforms}
          width={size.width}
          height={size.height}
        >
          <ImageShader
            image={print}
            x={0}
            y={0}
            width={size.width}
            height={size.height}
            fit="cover"
          />
        </ShaderView>
      ) : null}
    </View>
  );
});
