import {
  Canvas,
  PaintStyle,
  Picture,
  Skia,
  StrokeCap,
  createPicture,
  type SkPicture,
} from "@shopify/react-native-skia";
import { memo, useEffect, useMemo } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import {
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
} from "react-native-reanimated";
import { createFlock, stepFlock, type Bird } from "../loaders/flock";
import { shouldReduceMotion } from "../motion";

export type MurmurLoaderProps = {
  /** Width and height. The flock needs at least 80 points to read. */
  size?: number;
  status?: "busy" | "done";
  color?: string;
  /** How many birds, up to 240. */
  count?: number;
  paused?: boolean;
  reducedMotion?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

export const MurmurLoader = memo(function MurmurLoader({
  size = 160,
  status = "busy",
  color = "#14203F",
  count = 150,
  paused = false,
  reducedMotion,
  accessibilityLabel,
  style,
}: MurmurLoaderProps) {
  const systemReducedMotion = useReducedMotion();
  const reduce = shouldReduceMotion(reducedMotion, systemReducedMotion);
  const birds = Math.round(Math.min(240, Math.max(12, count)));
  const paint = useMemo(() => {
    const created = Skia.Paint();
    created.setAntiAlias(true);
    created.setStyle(PaintStyle.Stroke);
    created.setStrokeCap(StrokeCap.Round);
    created.setColor(Skia.Color(color));
    return created;
  }, [color]);
  const settled = useSharedValue(status === "done");
  useEffect(() => settled.set(status === "done"), [settled, status]);

  const flock = useSharedValue<Bird[] | null>(null);
  const time = useSharedValue(0);
  const weight = useSharedValue(0);
  const blank = useMemo(() => createPicture(() => {}), []);
  const picture = useSharedValue<SkPicture>(blank);
  const loop = useFrameCallback(({ timeSincePreviousFrame }) => {
    const dt = Math.min(0.5, (timeSincePreviousFrame ?? 16) / 1000);
    let current = flock.get();
    if (current === null || current.length !== birds) {
      current = createFlock(birds);
      flock.set(current);
    }
    // Small steps, so a slow frame neither jumps nor slows the flock down.
    const steps = Math.ceil(dt / 0.034);
    for (let step = 0; step < steps; step += 1) {
      time.set(time.get() + (dt / steps) * (reduce ? 0.18 : 1));
      stepFlock(current, time.get(), settled.get(), dt / steps);
    }
    const heavy =
      weight.get() +
      ((settled.get() ? 1 : 0) - weight.get()) * (1 - Math.exp(-dt * 4));
    weight.set(heavy);
    const half = size / 2;
    const path = Skia.PathBuilder.Make();
    for (const bird of current) {
      // Each bird is as long as it is fast.
      const speed = Math.hypot(bird.vx, bird.vy) || 1;
      const length = Math.min(0.05, speed * 0.034);
      const x = half + bird.x * half;
      const y = half + bird.y * half;
      path.moveTo(x, y);
      path.lineTo(
        x - (bird.vx / speed) * length * half - 0.01,
        y - (bird.vy / speed) * length * half,
      );
    }
    const flying = path.build();
    paint.setStrokeWidth((size / 160) * (1.8 + heavy * 1.6));
    picture.set(
      createPicture((canvas) => {
        "worklet";
        canvas.drawPath(flying, paint);
      }),
    );
  }, false);
  useEffect(() => {
    loop.setActive(!paused);
    return () => loop.setActive(false);
  }, [loop, paused]);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={
        accessibilityLabel ?? (status === "done" ? "Done" : "Loading")
      }
      accessibilityState={{ busy: status === "busy" }}
      style={[{ width: size, height: size }, style]}
    >
      <Canvas style={{ width: size, height: size }}>
        <Picture picture={picture} />
      </Canvas>
    </View>
  );
});
