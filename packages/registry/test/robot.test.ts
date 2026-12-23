import { describe, expect, it } from "vitest";
import {
  createRobot,
  stepRobot,
  type RobotInput,
  type RobotLine,
  type RobotScene,
  type RobotState,
} from "../src/robot/simulation";

/** Lines of ten four-letter words, 300 points wide. */
const textLines = (count: number, last = 300): RobotLine[] =>
  Array.from({ length: count }, (_, index) => ({
    x: 0,
    floor: 90 + index * 38,
    width: index === count - 1 ? last : 300,
    start: index * 50,
    length: index === count - 1 ? Math.round((last / 300) * 49) : 49,
  }));
const wordEnds = Array.from({ length: 200 }, (_, index) => index * 5 + 4);
const row = (y: number) => ({ left: 0, labelRight: 120, right: 330, y });
const button = { x: 0, y: 400, width: 330, height: 64 };
const scene = (overrides: Partial<RobotScene> = {}): RobotScene => ({
  phase: "thinking",
  width: 330,
  edge: 16,
  size: 1,
  reducedMotion: false,
  track: { left: 14, right: 124, floor: 43 },
  lines: [],
  wordEnds,
  walkLines: 6,
  steps: [],
  done: 0,
  items: [],
  approved: false,
  holdDurationMs: 1_000,
  ...overrides,
});
const input = (overrides: Partial<RobotInput> = {}): RobotInput => ({
  gravityX: 0,
  gravityY: 1,
  held: false,
  ...overrides,
});
const numbers = (value: unknown): number[] =>
  typeof value === "number"
    ? [value]
    : value && typeof value === "object"
      ? Object.values(value).flatMap(numbers)
      : [];

function run(
  state: RobotState,
  current: RobotScene,
  ms: number,
  signals = input(),
  onFrame?: (elapsed: number) => void,
) {
  for (let elapsed = 0; elapsed < ms; elapsed += 1000 / 60) {
    stepRobot(state, current, signals, 1 / 60);
    if (!numbers(state).every(Number.isFinite))
      throw new Error(`Invalid robot at ${elapsed} ms in ${current.phase}`);
    onFrame?.(elapsed);
  }
}

describe("robot simulation", () => {
  it("walks in, then paces on its track while thinking", () => {
    const state = createRobot();
    stepRobot(state, scene(), input(), 1 / 60);
    expect(state.x).toBeLessThan(-16);
    run(state, scene(), 2_500);
    const seen: number[] = [];
    run(state, scene(), 12_000, input(), () => seen.push(state.x));
    expect(Math.min(...seen)).toBeGreaterThan(8);
    expect(Math.max(...seen)).toBeLessThan(130);
    expect(Math.max(...seen) - Math.min(...seen)).toBeGreaterThan(80);
  });

  it("keeps planted feet still and within reach at any speed", () => {
    const state = createRobot();
    run(state, scene(), 1_000);
    const lines = textLines(3);
    let planted: [number, number] | undefined;
    let speed = 0;
    run(state, scene({ phase: "answering", lines }), 6_000, input(), () => {
      const [left, right] = state.feet;
      if (state.leap || Math.abs(state.velocity) < 20) {
        planted = undefined;
        return;
      }
      speed = Math.max(speed, Math.abs(state.velocity));
      for (const foot of state.feet)
        expect(Math.abs(foot.x - state.x)).toBeLessThan(16);
      if (left.swing >= 1 && left.lift === 0) {
        // Same foot, same step: it must not slide along the ground.
        if (planted && planted[1] === state.line)
          expect(Math.abs(left.x - planted[0])).toBeLessThan(0.001);
        planted = [left.x, state.line];
      } else planted = undefined;
      expect(right.lift).toBeGreaterThanOrEqual(0);
    });
    expect(speed).toBeGreaterThan(200);
  });

  it("reveals whole words in order and ends at the full stop", () => {
    const state = createRobot();
    run(state, scene(), 1_500);
    const lines = textLines(2, 120);
    const total = lines[1]!.start + lines[1]!.length;
    let before = 0;
    run(state, scene({ phase: "answering", lines }), 6_000, input(), () => {
      expect(state.shown).toBeGreaterThanOrEqual(before);
      if (state.shown > 0 && state.shown < total)
        expect([...wordEnds, 50]).toContain(state.shown);
      before = state.shown;
    });
    expect(state.shown).toBe(total);
    expect(state.x).toBeCloseTo(132, -1);
    expect(state.y).toBe(lines[1]!.floor);
  });

  it("leaves a long answer alone, shows all of it, and returns to the end", () => {
    const state = createRobot();
    run(state, scene(), 1_500);
    const long = scene({ phase: "answering", lines: textLines(3) });
    run(state, long, 5_000);
    for (let count = 4; count <= 12; count += 1)
      run(state, { ...long, lines: textLines(count) }, 1_500);
    expect(state.away).toBe(true);
    expect(state.shown).toBe(11 * 50 + 49);
    run(
      state,
      { ...long, phase: "complete", lines: textLines(12, 200) },
      3_000,
    );
    expect(state.away).toBe(false);
    expect(state.x).toBeCloseTo(212, -1);
  });

  it("keeps up when an answer arrives all at once", () => {
    const state = createRobot();
    const current = scene({ phase: "answering", lines: textLines(5, 150) });
    run(state, current, 5_000);
    expect(state.shown).toBe(4 * 50 + 25);
  });

  it("lights a list in order, label before detail, then jumps down", () => {
    const state = createRobot();
    run(state, scene(), 1_500);
    const list = scene({
      phase: "listing",
      lines: textLines(1, 200),
      items: [row(130), row(172), row(214)],
    });
    const order: number[] = [];
    let darkest = 0;
    run(state, list, 9_000, input(), () => {
      if (order[order.length - 1] !== state.lit) order.push(state.lit);
      darkest = Math.max(darkest, state.room);
    });
    expect(order).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(darkest).toBeGreaterThan(0.9);
    expect(state.torch).toBeLessThan(0.05);
    expect(state.y).toBe(list.lines[0]!.floor);

    let flipped = 0;
    run(state, { ...list, phase: "approval", button }, 2_500, input(), () => {
      flipped = Math.max(flipped, Math.abs(state.spin));
    });
    expect(flipped).toBeGreaterThan(5);
    expect(state.onButton).toBe(true);
    expect(state.y).toBeCloseTo(button.y + 1, 0);
  });

  it("goes straight to the button when held early, showing everything", () => {
    const state = createRobot();
    run(state, scene(), 1_500);
    const current = scene({
      phase: "approval",
      lines: textLines(3),
      items: [row(230), row(272)],
      button,
    });
    run(state, current, 200);
    expect(state.shown).toBeLessThan(149);
    run(state, current, 1_200, input({ held: true }));
    expect(state.onButton).toBe(true);
    expect(state.shown).toBe(149);
    expect(state.lit).toBe(4);
  });

  it("keeps real time on a device that draws slowly", () => {
    const play = (seconds: number) => {
      const state = createRobot();
      const answer = scene({ phase: "answering", lines: textLines(2) });
      for (let elapsed = 0; elapsed < 2.4; elapsed += seconds)
        stepRobot(state, answer, input(), seconds);
      return state.shown;
    };
    expect(play(0.2)).toBeGreaterThan(play(1 / 60) - 12);
  });

  it("approves once per hold and walks the fill across", () => {
    const state = createRobot();
    const current = scene({
      phase: "approval",
      lines: textLines(1, 200),
      button,
    });
    run(state, current, 5_000);
    expect(state.progress).toBe(0);
    const fills: number[] = [];
    run(state, current, 3_000, input({ held: true }), (elapsed) => {
      if (state.filled) fills.push(elapsed);
      state.filled = false;
      if (elapsed > 500 && elapsed < 900)
        expect(Math.abs(state.x - state.progress * 330)).toBeLessThan(40);
    });
    expect(fills).toHaveLength(1);
    expect(fills[0]).toBeGreaterThan(900);
    expect(fills[0]).toBeLessThan(1_100);
  });

  it("empties the button after an early release or a failed approval", () => {
    const state = createRobot();
    const current = scene({
      phase: "approval",
      lines: textLines(1, 200),
      button,
    });
    run(state, current, 5_000);
    run(state, current, 600, input({ held: true }));
    expect(state.progress).toBeGreaterThan(0.4);
    run(state, current, 100);
    expect(state.mood).toBe("worry");
    run(state, current, 1_500);
    expect(state.progress).toBe(0);
    expect(state.filled).toBe(false);

    run(state, { ...current, approved: true }, 1_000);
    expect(state.progress).toBe(1);
    run(state, current, 1_500);
    expect(state.progress).toBe(0);
  });

  it("celebrates, then powers down instead of animating forever", () => {
    const state = createRobot();
    const current = scene({
      phase: "complete",
      lines: textLines(1, 200),
      button,
      approved: true,
    });
    run(state, current, 4_000);
    expect(state.mood).toBe("happy");
    expect(state.asleep).toBe(false);
    run(state, current, 12_000);
    expect(state.asleep).toBe(true);
    run(state, scene(), 1_000);
    expect(state.asleep).toBe(false);
    expect(state.shown).toBe(0);
  });

  it("shines at the step that is running", () => {
    const state = createRobot();
    const steps = [row(80), row(122), row(164)];
    for (let done = 0; done < 3; done += 1) {
      run(state, scene({ phase: "working", steps, done }), 2_500);
      expect(state.light).toBeGreaterThan(0.9);
      expect(state.aimY.value).toBeCloseTo(steps[done]!.y, 0);
    }
    run(state, scene({ phase: "working", steps, done: 3 }), 1_500);
    expect(state.torch).toBeLessThan(0.05);
  });

  it("leans against a tilt to stay upright", () => {
    const state = createRobot();
    const current = scene({ phase: "complete", lines: textLines(1, 200) });
    run(state, current, 4_000);
    run(state, current, 1_500, input({ gravityX: 0.4, gravityY: 0.9 }));
    expect(state.lean.value).toBeLessThan(-0.2);
    run(state, current, 1_500, input({ gravityX: -0.4, gravityY: 0.9 }));
    expect(state.lean.value).toBeGreaterThan(0.2);
  });

  it("shows everything at once and stays still with reduced motion", () => {
    const state = createRobot();
    const current = scene({
      phase: "listing",
      reducedMotion: true,
      lines: textLines(4),
      items: [row(260), row(302)],
    });
    stepRobot(state, current, input({ gravityX: 0.6 }), 1 / 60);
    expect(state.shown).toBe(199);
    expect(state.lit).toBe(4);
    const before = JSON.stringify([state.x, state.y, state.feet, state.lean]);
    run(state, current, 1_000, input({ gravityX: -0.6 }));
    expect(JSON.stringify([state.x, state.y, state.feet, state.lean])).toBe(
      before,
    );
    const approval: RobotScene = { ...current, phase: "approval", button };
    run(state, approval, 1_100, input({ held: true }));
    expect(state.filled).toBe(true);
  });

  it("survives missing layout and sudden phase changes", () => {
    const state = createRobot();
    const phases = [
      "approval",
      "working",
      "listing",
      "thinking",
      "complete",
      "answering",
      "idle",
    ] as const;
    for (const phase of [...phases, ...phases]) {
      run(state, scene({ phase, track: undefined }), 200);
      run(state, scene({ phase, button, items: [row(200)] }), 200);
      run(state, scene({ phase, lines: textLines(2) }), 200);
      stepRobot(state, scene({ phase }), input({ held: true }), 5);
    }
  });
});
