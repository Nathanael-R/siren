import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  angleBetween,
  dialAngle,
  dialIndex,
  pointerAngle,
} from "../src/controls/dial";
import { fusePoint } from "../src/controls/fuse";
import { darkroomShader } from "../src/loaders/darkroom-shader";
import { createFlock, stepFlock } from "../src/loaders/flock";
import { foldFaces } from "../src/loaders/fold";
import { haloShader } from "../src/loaders/halo-shader";
import {
  cues,
  goodbyes,
  renderCue,
  sampleRate,
  toWavUri,
} from "../src/sounds/cues";
import { tideShader } from "../src/voice/tide-shader";

const range = (count: number) => Array.from({ length: count }, (_, i) => i);

describe("interface sounds", () => {
  it.each(Object.entries({ ...cues, ...goodbyes }))(
    "%s is quiet, clean, and ends in silence",
    (_, score) => {
      const samples = renderCue(score);
      const peak = samples.reduce((top, x) => Math.max(top, Math.abs(x)), 0);
      expect(samples.every(Number.isFinite)).toBe(true);
      expect(peak).toBeGreaterThan(0.005);
      expect(peak).toBeLessThan(0.35);
      // A cue that starts or stops away from zero clicks.
      expect(Math.abs(samples[0]!)).toBeLessThan(0.001);
      expect(Math.abs(samples.at(-1)!)).toBeLessThan(0.002);
    },
  );

  it("wraps samples in a WAV that players can open", () => {
    const uri = toWavUri(Float32Array.of(0, 1, -1, 0.5));
    expect(uri.startsWith("data:audio/wav;base64,")).toBe(true);
    const bytes = Buffer.from(uri.split(",")[1]!, "base64");
    expect(bytes.toString("latin1", 0, 4)).toBe("RIFF");
    expect(bytes.readUInt32LE(4)).toBe(bytes.length - 8);
    expect(bytes.readUInt32LE(24)).toBe(sampleRate);
    expect(bytes.readUInt32LE(40)).toBe(8);
    expect(range(4).map((i) => bytes.readInt16LE(44 + i * 2))).toEqual([
      0, 32_767, -32_767, 16_384,
    ]);
  });
});

describe("murmur flock", () => {
  it("stays in view while flying and draws a tick when settled", () => {
    const flock = createFlock(150);
    let farthest = 0;
    for (let time = 0; time < 60; time += 1 / 60) {
      stepFlock(flock, time, false, 1 / 60);
      for (const { x, y } of flock)
        farthest = Math.max(farthest, Math.abs(x), Math.abs(y));
    }
    expect(farthest).toBeLessThan(1.1);
    for (let time = 60; time < 63; time += 1 / 60)
      stepFlock(flock, time, true, 1 / 60);
    const first = flock[0]!;
    const corner = flock[49]!;
    const end = flock.at(-1)!;
    expect(corner.y).toBeGreaterThan(first.y + 0.15);
    expect(corner.y).toBeGreaterThan(end.y + 0.4);
    expect(end.x).toBeGreaterThan(corner.x + 0.4);
  });
});

describe("endless fold", () => {
  it("joins one fold to the next without a jump, and stays in its circle", () => {
    const area = (progress: number) =>
      foldFaces(progress).map(({ points: [a, b, c] }) =>
        Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])),
      );
    // Fully folded and zoomed, one half covers the other at the first size.
    const [bottom, top] = area(0.99999);
    const whole = area(1).reduce((total, x) => total + x, 0);
    expect(top).toBeCloseTo(whole, 2);
    expect(bottom).toBeCloseTo(whole, 2);
    const corners = (progress: number) =>
      foldFaces(progress).flatMap(({ points }) => points);
    const key = (points: number[][]) =>
      points.map(([x, y]) => `${x!.toFixed(2)},${y!.toFixed(2)}`);
    const after = new Set(
      key(corners(1)).map((k) => k.replace("-0.00", "0.00")),
    );
    const before = key(foldFaces(0.999999)[1]!.points);
    for (const point of before)
      expect([...after, "0.00,-0.36"]).toContain(
        point.replace("-0.00", "0.00"),
      );
    for (const at of range(400))
      for (const [x, y] of corners(at / 200))
        expect(Math.hypot(x, y)).toBeLessThan(1.31);
    expect(foldFaces(0.999)[1]!.side).toBe(foldFaces(1)[0]!.side);
  });
});

describe("effort dial", () => {
  it("maps angles to options and back", () => {
    for (const count of [2, 3, 5, 7])
      for (const index of range(count))
        expect(dialIndex(dialAngle(index, count), count)).toBe(index);
    expect(dialIndex(-400, 5)).toBe(0);
    expect(dialIndex(400, 5)).toBe(4);
    expect(dialIndex(0, 1)).toBe(0);
    expect(pointerAngle(0, -10)).toBeCloseTo(0);
    expect(pointerAngle(10, 0)).toBeCloseTo(90);
    expect(angleBetween(175, -175)).toBe(10);
    expect(angleBetween(-175, 175)).toBe(-10);
  });
});

describe("undo fuse", () => {
  it("goes once around the card, clockwise, without jumps", () => {
    const at = (progress: number) => fusePoint(progress, 300, 90, 31);
    expect(at(0)).toEqual({ x: 150, y: 0 });
    expect(at(1).x).toBeCloseTo(150);
    expect(at(1).y).toBeCloseTo(0);
    expect(at(0.1).x).toBeGreaterThan(150);
    expect(at(0.9).x).toBeLessThan(150);
    const steps = range(1000).map((step) => {
      const from = at(step / 1000);
      const to = at((step + 1) / 1000);
      return Math.hypot(to.x - from.x, to.y - from.y);
    });
    expect(Math.max(...steps) - Math.min(...steps)).toBeLessThan(0.01);
  });
});

describe("light shaders", async () => {
  const require = createRequire(import.meta.url);
  const entry = require.resolve("canvaskit-wasm/bin/full/canvaskit.js");
  const init = require(entry) as typeof import("canvaskit-wasm").default;
  const skia = await init({ locateFile: (file) => join(dirname(entry), file) });
  type Values = Record<string, number | number[]>;

  function draw(source: string, uniforms: Values, picture?: number[]) {
    let problem = "";
    const effect = skia.RuntimeEffect.Make(source, (message) => {
      problem = message;
    });
    expect(problem).toBe("");
    const names = range(effect!.getUniformCount()).map((index) =>
      effect!.getUniformName(index),
    );
    expect([...names].sort()).toEqual(Object.keys(uniforms).sort());
    const values = names.flatMap((name) => uniforms[name]!);
    expect(values).toHaveLength(effect!.getUniformFloatCount());
    const [width, height] = uniforms.size as [number, number];
    const canvas = skia.MakeSurface(width, height)!.getCanvas();
    canvas.clear(skia.TRANSPARENT);
    const paint = new skia.Paint();
    paint.setShader(
      picture
        ? effect!.makeShaderWithChildren(values, [
            skia.Shader.MakeColor(
              Float32Array.from(picture),
              skia.ColorSpace.SRGB,
            ),
          ])
        : effect!.makeShader(values),
    );
    canvas.drawPaint(paint);
    const pixels = canvas.readPixels(0, 0, {
      width,
      height,
      colorType: skia.ColorType.RGBA_8888,
      alphaType: skia.AlphaType.Unpremul,
      colorSpace: skia.ColorSpace.SRGB,
    })!;
    return (x: number, y: number) =>
      Array.from(pixels.slice((y * width + x) * 4, (y * width + x) * 4 + 4));
  }

  const tide = (overrides: Values = {}): Values => ({
    size: [40, 60],
    time: 3,
    person: 0,
    assistant: 0,
    thinking: 0,
    closing: 0,
    live: 1,
    muted: 0,
    night: 0,
    cool: [0.33, 0.62, 1, 0.42, 0.86, 0.86, 0.72, 0.8, 1],
    warm: [1, 0.47, 0.36, 1, 0.73, 0.33, 1, 0.66, 0.76],
    ...overrides,
  });
  const light = (at: (x: number, y: number) => number[], y: number) =>
    range(40).reduce((total, x) => total + at(x, y)[3]!, 0) / 40;

  it("raises the light of whoever is talking", () => {
    const quiet = draw(tideShader, tide());
    const person = draw(tideShader, tide({ person: 1 }));
    const assistant = draw(tideShader, tide({ assistant: 1 }));
    expect(light(person, 40)).toBeGreaterThan(light(quiet, 40) + 40);
    expect(light(assistant, 19)).toBeGreaterThan(light(quiet, 19) + 40);
    const [red, , blue] = person(20, 58);
    expect(blue).toBeGreaterThan(red!);
    const [warmRed, , warmBlue] = assistant(20, 1);
    expect(warmRed).toBeGreaterThan(warmBlue!);
  });

  it("gathers in the middle to think, then closes to a line and goes out", () => {
    const thinking = draw(tideShader, tide({ thinking: 1 }));
    expect(light(thinking, 30)).toBeGreaterThan(light(thinking, 12) + 40);
    const line = draw(tideShader, tide({ closing: 0.6 }));
    expect(line(20, 30)[3]).toBeGreaterThan(60);
    expect(line(20, 8)[3]).toBeLessThan(12);
    expect(light(draw(tideShader, tide({ closing: 1 })), 30)).toBeLessThan(6);
  });

  it("draws a ring that stays inside its canvas and ends as a tick", () => {
    const ring = (done: number) =>
      draw(haloShader, {
        size: [68, 68],
        time: 2,
        done,
        radius: 20,
        stroke: 3,
        colors: [1, 0.8, 0.4, 1, 0.5, 0.4, 0.5, 0.8, 1, 0.5, 0.9, 0.9],
        doneColor: [0.4, 0.8, 0.7],
      });
    const busy = ring(0);
    const done = ring(1);
    expect(busy(34, 34)[3]).toBeLessThan(10);
    expect(busy(0, 34)[3]).toBe(0);
    expect(done(34, 14)[3]).toBeGreaterThan(180);
    // The corner of the tick.
    expect(done(32, 40)[3]).toBeGreaterThan(180);
  });

  it("starts as blank paper and ends as exactly the image", () => {
    const print = (progress: number, ready = 1) =>
      draw(
        darkroomShader,
        {
          size: [40, 30],
          time: 1,
          progress,
          ready,
          touch: [20, 15],
          ripple: 0.5,
          paper: [1, 1, 1],
        },
        [0.2, 0.4, 0.6, 1],
      )(20, 15);
    expect(Math.min(...print(0))).toBeGreaterThan(225);
    expect(Math.min(...print(0.9, 0))).toBeGreaterThan(225);
    expect(print(1)).toEqual([51, 102, 153, 255]);
  });
});
