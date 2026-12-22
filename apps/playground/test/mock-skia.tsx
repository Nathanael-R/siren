import type { ReactNode } from "react";
import { View } from "react-native";

/** Enough of React Native Skia to render liquid components without a GPU. */
const Pass = ({ children }: { children?: ReactNode }) => (
  <View>{children}</View>
);
const image = {};
const surface = {
  getCanvas: () => ({
    scale: jest.fn(),
    translate: jest.fn(),
    drawText: jest.fn(),
  }),
  flush: jest.fn(),
  makeImageSnapshot: () => image,
};

export const mockSkia = {
  Canvas: Pass,
  Rect: Pass,
  Shader: Pass,
  Image: () => null,
  ImageShader: () => null,
  matchFont: () => ({
    measureText: () => ({ width: 80 }),
    getMetrics: () => ({ ascent: -14, descent: 4, leading: 0 }),
  }),
  Skia: {
    RuntimeEffect: { Make: () => ({}) },
    Surface: { Make: () => surface },
    Paint: () => ({ setColor: jest.fn(), setAntiAlias: jest.fn() }),
    Color: () => new Float32Array([1, 1, 1, 1]),
  },
};
