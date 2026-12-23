import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { liquidShader } from "../src/liquid/shader";
import {
  createLiquid,
  poolColumns,
  stepLiquid,
  stretchedRadius,
  type LiquidInput,
  type LiquidScene,
  type LiquidState,
} from "../src/liquid/simulation";
import { liquidBounds, liquidUniforms } from "../src/liquid/uniforms";

const button = { x: 0, y: 200, width: 330, height: 64 };
const scene = (overrides: Partial<LiquidScene> = {}): LiquidScene => ({
  phase: "thinking",
  energy: 0.6,
  thickness: 0.4,
  reducedMotion: false,
  source: { x: 60, y: 6 },
  wave: { x: 4, y: 50, width: 150 },
  approved: false,
  holdDurationMs: 1_000,
  ...overrides,
});
const input = (overrides: Partial<LiquidInput> = {}): LiquidInput => ({
  gravityX: 0,
  gravityY: 1,
  held: false,
  touch: 0.5,
  ...overrides,
});
const look = {
  tint: [1, 0.7, 0.14],
  surface: [1, 1, 1],
  ink: [0, 0, 0],
  clarity: 0.8,
};

/** Runs at 60 frames a second and fails on the first invalid number. */
function run(
  state: LiquidState,
  current: LiquidScene,
  ms: number,
  signals = input(),
  onFrame?: (elapsed: number) => void,
) {
  for (let elapsed = 0; elapsed < ms; elapsed += 1000 / 60) {
    stepLiquid(state, current, signals, 1 / 60);
    const uniforms = liquidUniforms(state, current, look);
    if (!Object.values(uniforms).flat().every(Number.isFinite))
      throw new Error(`Invalid liquid at ${elapsed} ms in ${current.phase}`);
    onFrame?.(elapsed);
  }
}
const visible = (state: LiquidState) =>
  poolColumns(state, button.height).map((amount) =>
    Math.min(button.height, Math.max(0, amount)),
  );
const sum = (values: number[]) => values.reduce((total, x) => total + x, 0);

describe("liquid simulation", () => {
  it("stays valid through a whole reply, at any thickness and tilt", () => {
    for (const thickness of [0, 0.4, 1])
      for (const gravityX of [-1, 0, 0.6]) {
        const state = createLiquid();
        const tilted = input({ gravityX, gravityY: 0.4 });
        const steps = { x: 14, centers: [47, 93, 139, 185], done: 0 };
        const cursor = { x: 40, y: 60, line: 0 };
        run(state, scene({ thickness }), 3_000, tilted);
        for (let done = 0; done <= 4; done += 1)
          run(
            state,
            scene({ thickness, phase: "working", steps: { ...steps, done } }),
            700,
            tilted,
          );
        for (let line = 0; line < 4; line += 1)
          run(
            state,
            scene({
              thickness,
              phase: "answering",
              cursor: { ...cursor, x: 300 - line * 40, line },
            }),
            300,
            tilted,
          );
        const approval = scene({
          thickness,
          phase: "approval",
          stop: { x: 200, y: 150 },
          button,
        });
        run(state, approval, 3_000, tilted);
        run(state, { ...approval, approved: true }, 2_000, tilted);
        run(state, scene({ phase: "complete" }), 1_000, tilted);
      }
  });

  it("survives missing layout, sudden phase changes, and long frames", () => {
    const state = createLiquid();
    const phases = [
      "working",
      "approval",
      "thinking",
      "complete",
      "answering",
      "idle",
    ] as const;
    for (const phase of phases) {
      run(state, scene({ phase, wave: undefined, source: undefined }), 100);
      run(state, scene({ phase, button }), 100);
      stepLiquid(state, scene({ phase }), input(), 5);
    }
  });

  it("carries the wave into the first step", () => {
    const state = createLiquid();
    run(state, scene(), 3_000);
    const steps = { x: 14, centers: [47, 93], done: 0 };
    stepLiquid(state, scene({ phase: "working", steps }), input(), 1 / 60);
    const shown = state.drops.filter((drop) => drop.now[4]! > 0);
    expect(shown.length).toBeGreaterThan(8);
    expect(Math.max(...shown.map((drop) => drop.now[2]!))).toBeGreaterThan(90);
    run(state, scene({ phase: "working", steps }), 1_500);
    const active = state.drops.filter((drop) => drop.now[4]! > 7);
    expect(active).toHaveLength(1);
    expect(active[0]!.now[1]).toBeCloseTo(47, -1);
  });

  it("gets thinner as a drop stretches, keeping its area", () => {
    const drop = {
      now: [0, 0, 0, 20, 6],
      velocity: [],
      goal: [],
      free: true,
      keepsVolume: true,
    };
    const radius = stretchedRadius(drop);
    expect(radius).toBeLessThan(6);
    expect(Math.PI * radius ** 2 + 2 * radius * 20).toBeCloseTo(
      Math.PI * 6 ** 2,
    );
  });

  it("runs downhill and keeps its volume when tilted", () => {
    const state = createLiquid();
    const approval = scene({ phase: "approval", button });
    run(state, approval, 4_000);
    const level = sum(visible(state));
    for (const gravityX of [0.35, -0.35]) {
      run(state, approval, 5_000, input({ gravityX, gravityY: 0.94 }));
      const columns = visible(state);
      const left = sum(columns.slice(0, 12));
      const right = sum(columns.slice(12));
      if (gravityX > 0) expect(right).toBeGreaterThan(left * 3);
      else expect(left).toBeGreaterThan(right * 3);
      expect(sum(columns) / level).toBeCloseTo(1, 1);
    }
  });

  it("sloshes past its resting place after a quick tilt", () => {
    const state = createLiquid();
    const approval = scene({ phase: "approval", button, thickness: 0 });
    run(state, approval, 4_000);
    const tilted = input({ gravityX: 0.12, gravityY: 0.99 });
    let peak = 0;
    run(state, approval, 6_000, tilted, () => {
      peak = Math.max(peak, visible(state)[23]!);
    });
    expect(peak).toBeGreaterThan(visible(state)[23]! * 1.15);
  });

  it("approves once per hold, in the promised time", () => {
    const state = createLiquid();
    const approval = scene({ phase: "approval", button });
    run(state, approval, 3_000);
    const fills: number[] = [];
    run(state, approval, 3_000, input({ held: true }), (elapsed) => {
      if (state.filled) fills.push(elapsed);
      state.filled = false;
    });
    expect(fills).toHaveLength(1);
    expect(fills[0]).toBeGreaterThan(900);
    expect(fills[0]).toBeLessThan(1_100);
  });

  it("drains without approving when released early", () => {
    const state = createLiquid();
    const approval = scene({ phase: "approval", button });
    run(state, approval, 3_000);
    const resting = state.level;
    run(state, approval, 800, input({ held: true }));
    expect(state.level).toBeGreaterThan(0.8);
    run(state, approval, 4_000);
    expect(state.filled).toBe(false);
    expect(state.level).toBeCloseTo(resting, 1);
  });

  it("takes no longer to fill on a device that draws slowly", () => {
    const state = createLiquid();
    const approval = scene({ phase: "approval", button });
    run(state, approval, 3_000);
    let elapsed = 0;
    while (!state.filled && elapsed < 6) {
      stepLiquid(state, approval, input({ held: true }), 0.2);
      elapsed += 0.2;
    }
    expect(elapsed).toBeLessThan(1.7);
  });

  it("holds still and ignores tilt with reduced motion", () => {
    const state = createLiquid();
    const tilted = input({ gravityX: 0.7, gravityY: 0.7 });
    const calm = scene({ reducedMotion: true });
    run(state, calm, 500, tilted);
    const before = liquidUniforms(state, calm, look);
    run(state, calm, 2_000, tilted);
    expect(liquidUniforms(state, calm, look).columns).toEqual(before.columns);
    expect(state.flying).toEqual([]);

    const approval = scene({ reducedMotion: true, phase: "approval", button });
    run(state, approval, 3_000, tilted);
    const columns = visible(state);
    expect(Math.max(...columns) - Math.min(...columns)).toBeLessThan(0.01);
    run(state, approval, 1_200, { ...tilted, held: true });
    expect(state.filled).toBe(true);
  });

  it("repeats exactly, so scenarios are deterministic", () => {
    const play = () => {
      const state = createLiquid(7);
      run(state, scene(), 4_000);
      return liquidUniforms(state, scene(), look);
    };
    expect(play()).toEqual(play());
  });
});

describe("liquid shader", async () => {
  const require = createRequire(import.meta.url);
  const entry = require.resolve("canvaskit-wasm/bin/full/canvaskit.js");
  const init = require(entry) as typeof import("canvaskit-wasm").default;
  const skia = await init({ locateFile: (file) => join(dirname(entry), file) });
  let problem = "";
  const effect = skia.RuntimeEffect.Make(liquidShader, (message) => {
    problem = message;
  });

  it("compiles as SkSL and matches the uniforms it is given", () => {
    expect(problem).toBe("");
    const uniforms = liquidUniforms(createLiquid(), scene(), look);
    const names = Array.from({ length: effect!.getUniformCount() }, (_, i) =>
      effect!.getUniformName(i),
    );
    expect(names.sort()).toEqual(Object.keys(uniforms).sort());
    expect(Object.values(uniforms).flat()).toHaveLength(
      effect!.getUniformFloatCount(),
    );
  });

  it("draws liquid inside its bounds and nothing outside them", () => {
    const state = createLiquid();
    const approval = scene({ phase: "approval", button });
    run(state, approval, 3_000);
    // Drawn at a quarter of the size, because this runs without a GPU.
    const scale = 0.25;
    const size = { width: 100, height: 80 };
    const surface = skia.MakeSurface(size.width, size.height)!;
    const canvas = surface.getCanvas();
    canvas.clear(skia.TRANSPARENT);
    canvas.scale(scale, scale);
    const uniforms = liquidUniforms(state, approval, look) as Record<
      string,
      number | number[]
    >;
    const values = Array.from({ length: effect!.getUniformCount() }, (_, i) =>
      [uniforms[effect!.getUniformName(i)]!].flat(),
    ).flat();
    const empty = skia.Shader.MakeColor(skia.TRANSPARENT, skia.ColorSpace.SRGB);
    const paint = new skia.Paint();
    paint.setShader(effect!.makeShaderWithChildren(values, [empty]));
    canvas.drawPaint(paint);
    const pixels = canvas.readPixels(0, 0, {
      ...size,
      colorType: skia.ColorType.RGBA_8888,
      alphaType: skia.AlphaType.Unpremul,
      colorSpace: skia.ColorSpace.SRGB,
    })!;
    const alpha = (x: number, y: number) =>
      pixels[
        (Math.round(y * scale) * size.width + Math.round(x * scale)) * 4 + 3
      ];
    expect(alpha(165, 252)).toBe(255);
    expect(alpha(165, 215)).toBe(0);
    const bounds = liquidBounds(state, approval);
    const stray: number[][] = [];
    for (let y = 0; y < size.height; y += 1)
      for (let x = 0; x < size.width; x += 1) {
        const left = x / scale;
        const top = y / scale;
        const outside =
          left < bounds.x ||
          top < bounds.y ||
          left > bounds.x + bounds.width ||
          top > bounds.y + bounds.height;
        if (outside && alpha(left, top) !== 0) stray.push([left, top]);
      }
    expect(stray).toEqual([]);
  });
});
