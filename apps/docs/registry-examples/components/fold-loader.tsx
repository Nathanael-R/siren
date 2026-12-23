import {
  Canvas,
  Picture,
  Skia,
  createPicture,
} from "@shopify/react-native-skia";
import { memo, useMemo } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { useDerivedValue, useReducedMotion } from "react-native-reanimated";
import { useClock } from "../light/use-clock";
import { foldFaces } from "../loaders/fold";
import { shouldReduceMotion } from "../motion";

export type FoldLoaderProps = {
  size?: number;
  /** The two sides of the paper. */
  colors?: readonly [string, string];
  /** Folds per second. */
  speed?: number;
  paused?: boolean;
  reducedMotion?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

const paper = ["#FFFAF0", "#F0523D"] as const;

export const FoldLoader = memo(function FoldLoader({
  size = 64,
  colors = paper,
  speed = 0.75,
  paused = false,
  reducedMotion,
  accessibilityLabel = "Loading",
  style,
}: FoldLoaderProps) {
  const systemReducedMotion = useReducedMotion();
  const reduce = shouldReduceMotion(reducedMotion, systemReducedMotion);
  const folds = useClock(!paused, reduce ? 0.2 : speed);
  const sides = useMemo(
    () => colors.map((color) => Skia.Color(color)),
    [colors],
  );
  const paint = useMemo(() => {
    const created = Skia.Paint();
    created.setAntiAlias(true);
    return created;
  }, []);
  const picture = useDerivedValue(() => {
    const faces = foldFaces(folds.get());
    const scale = size * 0.38;
    return createPicture((canvas) => {
      "worklet";
      canvas.translate(size / 2, size / 2);
      canvas.scale(scale, -scale);
      for (const { points, side, light } of faces) {
        const [a, b, c] = points;
        const shape = Skia.PathBuilder.Make()
          .moveTo(a[0], a[1])
          .lineTo(b[0], b[1])
          .lineTo(c[0], c[1])
          .close()
          .build();
        const color = sides[side]!;
        paint.setColor(
          Float32Array.of(
            color[0]! * light,
            color[1]! * light,
            color[2]! * light,
            color[3]!,
          ),
        );
        canvas.drawPath(shape, paint);
      }
    });
  }, [paint, sides, size]);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ busy: true }}
      style={[{ width: size, height: size }, style]}
    >
      <Canvas style={{ width: size, height: size }}>
        <Picture picture={picture} />
      </Canvas>
    </View>
  );
});
