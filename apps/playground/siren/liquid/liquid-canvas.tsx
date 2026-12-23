import {
  Canvas,
  Image,
  ImageShader,
  Rect,
  Shader,
  Skia,
  matchFont,
  type SkFont,
  type SkImage,
  type SkRuntimeEffect,
} from "@shopify/react-native-skia";
import { developmentWarning } from "@siren-ui/core/warnings";
import { useEffect, useMemo } from "react";
import {
  PixelRatio,
  Platform,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import {
  runOnJS,
  useDerivedValue,
  useFrameCallback,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";
import {
  DeviceGravity,
  uprightGravity,
  type Gravity,
} from "../reply/device-gravity";
import { liquidShader } from "./shader";
import {
  createLiquid,
  stepLiquid,
  type LiquidRect,
  type LiquidScene,
  type LiquidState,
} from "./simulation";
import { liquidBounds, liquidUniforms, type LiquidLook } from "./uniforms";

/** Appearance and behavior shared by every liquid component. */
export type LiquidStyleProps = {
  /** Color of the liquid. */
  tint?: string;
  /** 0 is solid color, 1 is a clear drop that bends what is behind it. */
  clarity?: number;
  /** 0 moves like water, 1 like syrup. */
  thickness?: number;
  /**
   * Solid color behind the liquid. Clear liquid is lit against it, so it must
   * match the surface the component sits on.
   */
  backgroundColor?: string;
  textColor?: string;
  /** Lets the liquid run downhill when the device tilts. */
  tilt?: boolean;
  /** Stops the simulation and the tilt sensor, for example off screen. */
  paused?: boolean;
  reducedMotion?: boolean;
};

export const liquidDefaults = {
  tint: "#FFB224",
  clarity: 0.78,
  thickness: 0.4,
  backgroundColor: "#FFFFFF",
  textColor: "#15171A",
};

export type LiquidLabel = {
  text: string;
  /** Defaults to the system font. Required for a bent label on web. */
  font?: SkFont | null;
};

let effect: SkRuntimeEffect | null | undefined;
function liquidEffect() {
  // Compiled on first use, because Skia loads late on web.
  effect ??= Skia.RuntimeEffect.Make(liquidShader);
  developmentWarning(
    "liquid-shader",
    effect !== null,
    "The liquid shader did not compile with this version of React Native Skia.",
  );
  return effect;
}

function channels(color: string): number[] {
  return Array.from(Skia.Color(color)).slice(0, 3);
}

/** The system font used for a label, or null where Skia cannot match one. */
export function liquidLabelFont(): SkFont | null {
  if (Platform.OS === "web") return null;
  return matchFont({
    fontFamily: Platform.select({
      ios: "Helvetica Neue",
      default: "sans-serif",
    }),
    fontSize: 17 * PixelRatio.getFontScale(),
    fontWeight: "600",
  });
}

/** Draws the label once, so the shader can sample it through the liquid. */
function drawLabel(
  text: string,
  font: SkFont,
  color: string,
  width: number,
  height: number,
): SkImage | null {
  const scale = PixelRatio.get();
  const surface = Skia.Surface.Make(
    Math.ceil(width * scale),
    Math.ceil(height * scale),
  );
  if (!surface) return null;
  const canvas = surface.getCanvas();
  const measured = Math.max(1, font.measureText(text).width);
  const fit = Math.min(1, Math.max(1, width - 40) / measured);
  const { ascent, descent } = font.getMetrics();
  const paint = Skia.Paint();
  paint.setColor(Skia.Color(color));
  paint.setAntiAlias(true);
  canvas.scale(scale, scale);
  canvas.translate(width / 2, height / 2);
  canvas.scale(fit, fit);
  canvas.drawText(text, -measured / 2, -(ascent + descent) / 2, paint, font);
  surface.flush();
  return surface.makeImageSnapshot();
}

export type LiquidCanvasProps = {
  scene: LiquidScene;
  tint: string;
  clarity: number;
  backgroundColor: string;
  textColor: string;
  tilt: boolean;
  paused: boolean;
  /** Set on the UI thread while the approve button is held. */
  held?: SharedValue<boolean>;
  touch?: SharedValue<number>;
  onFilled?: () => void;
  label?: LiquidLabel;
  style?: StyleProp<ViewStyle>;
};

const noButton: LiquidRect = { x: 0, y: 0, width: 1, height: 1 };

export function LiquidCanvas({
  scene,
  tint,
  clarity,
  backgroundColor,
  textColor,
  tilt,
  paused,
  held,
  touch,
  onFilled,
  label,
  style,
}: LiquidCanvasProps) {
  const source = liquidEffect();
  const look = useMemo<LiquidLook>(
    () => ({
      tint: channels(tint),
      surface: channels(backgroundColor),
      ink: channels(textColor),
      clarity: Math.min(1, Math.max(0, clarity)),
    }),
    [backgroundColor, clarity, textColor, tint],
  );
  const sceneValue = useSharedValue(scene);
  const lookValue = useSharedValue(look);
  useEffect(() => sceneValue.set(scene), [scene, sceneValue]);
  useEffect(() => lookValue.set(look), [look, lookValue]);

  const gravity = useSharedValue<Gravity>(uprightGravity);
  // Created on the UI thread and changed in place there, frame by frame.
  const liquid = useSharedValue<LiquidState | null>(null);
  const start = useMemo(() => {
    const state = createLiquid();
    return {
      uniforms: liquidUniforms(state, scene, look),
      bounds: liquidBounds(state, scene),
    };
    // Only the first frame uses this; the simulation takes over from there.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const frame = useSharedValue(start);
  const uniforms = useDerivedValue(() => frame.get().uniforms);
  const bounds = useDerivedValue(() => frame.get().bounds);

  const loop = useFrameCallback(({ timeSincePreviousFrame }) => {
    const current = sceneValue.get();
    const state = liquid.get() ?? createLiquid();
    if (liquid.get() === null) liquid.set(state);
    stepLiquid(
      state,
      current,
      {
        gravityX: gravity.get().x,
        gravityY: gravity.get().y,
        held: held?.get() ?? false,
        touch: touch?.get() ?? 0.5,
      },
      (timeSincePreviousFrame ?? 16) / 1000,
    );
    if (state.filled) {
      state.filled = false;
      if (onFilled) runOnJS(onFilled)();
    }
    frame.set({
      uniforms: liquidUniforms(state, current, lookValue.get()),
      bounds: liquidBounds(state, current),
    });
  }, false);
  const running = !paused && scene.phase !== "idle";
  useEffect(() => {
    loop.setActive(running);
    return () => loop.setActive(false);
  }, [loop, running]);

  const button = scene.button ?? noButton;
  const { text, font } = label ?? {};
  const labelImage = useMemo(
    () =>
      text && font && button.width > 1
        ? drawLabel(text, font, textColor, button.width, button.height)
        : null,
    [button.height, button.width, font, text, textColor],
  );
  const blank = useMemo(() => {
    const surface = Skia.Surface.Make(1, 1);
    return surface?.makeImageSnapshot() ?? null;
  }, []);
  const backdrop = labelImage ?? blank;
  if (!source || !backdrop) return null;

  return (
    <>
      {tilt && !scene.reducedMotion && running && Platform.OS !== "web" ? (
        <DeviceGravity value={gravity} />
      ) : null}
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[StyleSheet.absoluteFill, style]}
      >
        <Canvas style={styles.canvas}>
          {labelImage ? (
            <Image
              image={labelImage}
              x={button.x}
              y={button.y}
              width={button.width}
              height={button.height}
              fit="fill"
            />
          ) : null}
          <Rect rect={bounds}>
            <Shader source={source} uniforms={uniforms}>
              <ImageShader
                image={backdrop}
                x={button.x}
                y={button.y}
                width={button.width}
                height={button.height}
                fit="fill"
                tx="decal"
                ty="decal"
              />
            </Shader>
          </Rect>
        </Canvas>
        {text && !labelImage ? (
          // Skia has no matching font here, so the label sits on the liquid.
          <View
            style={[
              styles.label,
              {
                left: button.x,
                top: button.y,
                width: button.width,
                height: button.height,
              },
            ]}
          >
            <Text style={[styles.labelText, { color: textColor }]}>{text}</Text>
          </View>
        ) : null}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  canvas: { flex: 1 },
  label: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  labelText: { fontSize: 17, fontWeight: "600", textAlign: "center" },
});
