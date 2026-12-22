import {
  COLUMN_COUNT,
  poolColumns,
  stretchedRadius,
  type LiquidRect,
  type LiquidScene,
  type LiquidState,
} from "./simulation";

export type LiquidLook = {
  /** Linear 0 to 1 color channels. */
  tint: number[];
  surface: number[];
  ink: number[];
  /** 0 is solid color, 1 is a clear drop. */
  clarity: number;
};

/** Describes the current shape of the liquid to the shader. */
export function liquidUniforms(
  state: LiquidState,
  scene: LiquidScene,
  look: LiquidLook,
) {
  "worklet";
  const drops: number[] = [];
  const radii: number[] = [];
  for (const drop of state.drops) {
    for (let index = 0; index < 4; index += 1) drops.push(drop.now[index]!);
    radii.push(stretchedRadius(drop));
  }
  const columns: number[] = [];
  const { ribbon } = state;
  const waveOn = state.phase === "thinking" && ribbon && scene.wave;
  const { button } = scene;
  const poolOn =
    !waveOn &&
    button &&
    (state.phase === "approval" || state.phase === "complete");
  const width = ribbon ? Math.max(1, ribbon.right - ribbon.left) : 1;
  if (waveOn) {
    const squeeze = Math.min(
      2,
      Math.pow(Math.max(0.12, width / scene.wave!.width), -0.6),
    );
    for (let index = 0; index < COLUMN_COUNT; index += 1) {
      const bulge = Math.sin((Math.PI * index) / (COLUMN_COUNT - 1));
      columns.push(
        state.middle.height[index]! * Math.min(1, bulge * 2.2),
        (3.1 +
          (1.5 + ribbon.energy * 2.7) * Math.pow(Math.max(0, bulge), 0.7)) *
          squeeze +
          state.body.height[index]! * bulge,
      );
    }
  } else if (poolOn) {
    for (const height of poolColumns(state, button.height))
      columns.push(height, 0);
  } else
    for (let index = 0; index < COLUMN_COUNT; index += 1) columns.push(0, 0);

  return {
    drops,
    radii,
    columns,
    button: button
      ? [
          button.x + button.width / 2,
          button.y + button.height / 2,
          Math.max(1, button.width / 2 - 1),
          Math.max(1, button.height / 2 - 1),
        ]
      : [0, 0, 1, 1],
    wave: waveOn ? [ribbon.left, width, scene.wave!.y, 1] : [0, 1, 0, 0],
    pool: poolOn
      ? [button.y + button.height + (state.level < 0.02 ? 30 : 0), 1]
      : [0, 0],
    tint: look.tint,
    surface: look.surface,
    ink: look.ink,
    melt: 8 + scene.thickness * 13,
    clarity: look.clarity,
    roll: Math.atan2(state.gravityX, Math.max(0.25, Math.abs(state.gravityY))),
  };
}

/** The part of the canvas that holds liquid, so nothing else is shaded. */
export function liquidBounds(
  state: LiquidState,
  scene: LiquidScene,
): LiquidRect {
  "worklet";
  const margin = 26;
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  const include = (x: number, y: number, reach: number) => {
    left = Math.min(left, x - reach);
    right = Math.max(right, x + reach);
    top = Math.min(top, y - reach);
    bottom = Math.max(bottom, y + reach);
  };
  for (const { now } of state.drops) {
    const radius = now[4]!;
    if (radius <= 0) continue;
    include(now[0]!, now[1]!, radius + margin);
    include(now[2]!, now[3]!, radius + margin);
  }
  if (state.phase === "thinking" && state.ribbon && scene.wave) {
    include(state.ribbon.left, scene.wave.y, margin + 24);
    include(state.ribbon.right, scene.wave.y, margin + 24);
  }
  const { button } = scene;
  if (button && (state.phase === "approval" || state.phase === "complete")) {
    include(button.x, button.y, margin);
    include(button.x + button.width, button.y + button.height, margin);
  }
  return left < right
    ? { x: left, y: top, width: right - left, height: bottom - top }
    : { x: 0, y: 0, width: 0, height: 0 };
}
