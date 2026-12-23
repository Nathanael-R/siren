import {
  Canvas,
  Fill,
  Shader,
  Skia,
  type SkRuntimeEffect,
  type Uniforms,
} from "@shopify/react-native-skia";
import { developmentWarning } from "@siren-ui/core/warnings";
import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import type { SharedValue } from "react-native-reanimated";

const compiled = new Map<string, SkRuntimeEffect | null>();
/** Compiles a shader once, on first use, because Skia loads late on web. */
export function shaderEffect(source: string): SkRuntimeEffect | null {
  if (!compiled.has(source))
    compiled.set(source, Skia.RuntimeEffect.Make(source));
  const effect = compiled.get(source) ?? null;
  developmentWarning(
    "shader-view",
    effect !== null,
    "A Siren shader did not compile with this version of React Native Skia.",
  );
  return effect;
}

export function rgb(color: string): number[] {
  return Array.from(Skia.Color(color)).slice(0, 3);
}

/** Fills its bounds with a shader. Decorative, so assistive tech skips it. */
export function ShaderView({
  source,
  uniforms,
  width,
  height,
  softness = 1,
  style,
  children,
}: {
  source: string;
  uniforms: SharedValue<Uniforms>;
  width: number;
  height: number;
  /**
   * Draws this many times fewer pixels each way and scales up. Soft light has
   * no fine detail to lose, and a full screen becomes affordable.
   */
  softness?: number;
  style?: StyleProp<ViewStyle>;
  /** Child shaders, such as an image. */
  children?: ReactNode;
}) {
  const effect = shaderEffect(source);
  if (!effect || width <= 0 || height <= 0) return null;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.frame, { width, height }, style]}
    >
      <View
        style={{
          width: width / softness,
          height: height / softness,
          transformOrigin: "0 0",
          transform: [{ scale: softness }],
        }}
      >
        <Canvas style={{ width: width / softness, height: height / softness }}>
          <Fill>
            <Shader source={effect} uniforms={uniforms}>
              {children}
            </Shader>
          </Fill>
        </Canvas>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ frame: { overflow: "hidden" } });
