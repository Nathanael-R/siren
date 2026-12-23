/**
 * The liquid itself: drops on springs, and surfaces made of columns joined by
 * tension. Every function is a worklet and has no React or Skia dependency, so
 * it runs on the UI thread and can be tested as plain code.
 *
 * Worklets are not hoisted. Keep each function above the ones that call it.
 */

export type LiquidPhase =
  "idle" | "thinking" | "working" | "answering" | "approval" | "complete";

export type LiquidRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

/** Everything the liquid needs to know about the interface around it. */
export type LiquidScene = {
  phase: LiquidPhase;
  /** How hard the model is working, from 0 to 1. */
  energy: number;
  /** 0 is water, 1 is syrup. */
  thickness: number;
  reducedMotion: boolean;
  /** Resting line for the thinking wave. */
  wave?: { x: number; y: number; width: number };
  /** Where the first drop falls from. Omit to spread from the middle. */
  source?: { x: number; y: number };
  /** Vertical centers of the steps, and how many are finished. */
  steps?: { x: number; centers: number[]; done: number };
  /** Where streamed text currently ends. */
  cursor?: { x: number; y: number; line: number };
  /** Where the last drop rests once the text is finished. */
  stop?: { x: number; y: number };
  button?: LiquidRect;
  /** The button stays full while approval is pending or granted. */
  approved: boolean;
  holdDurationMs: number;
};

export type LiquidInput = {
  /** Gravity across the screen in g. x points right and y points down. */
  gravityX: number;
  gravityY: number;
  held: boolean;
  /** Finger position across the button, from 0 to 1. */
  touch: number;
};

type Drop = {
  /** [ax, ay, bx, by, radius] of a capsule. */
  now: number[];
  velocity: number[];
  goal: number[];
  free: boolean;
  /** A drop that keeps its volume gets thinner as it stretches. */
  keepsVolume: boolean;
};
type Surface = { height: number[]; velocity: number[] };
type Flying = {
  drop: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
};
type Transfer = {
  to: number;
  y: number;
  velocity: number;
  age: number;
  landed: boolean;
  snapped: boolean;
  bead?: { y: number; velocity: number };
};
type Fall = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  hang: number;
  landed: boolean;
};

export type LiquidState = {
  drops: Drop[];
  middle: Surface;
  body: Surface;
  pool: Surface;
  phase: LiquidPhase;
  /** Seconds since this phase started. */
  time: number;
  gravityX: number;
  gravityY: number;
  lean: number;
  leanVelocity: number;
  ribbon?: {
    left: number;
    right: number;
    leftVelocity: number;
    rightVelocity: number;
    energy: number;
  };
  fall?: Fall;
  flying: Flying[];
  wobble: { x: number; velocity: number }[];
  transfer?: Transfer;
  done: number;
  line: number;
  gust: number;
  level: number;
  levelVelocity: number;
  touch: number;
  touchVelocity: number;
  wasHeld: boolean;
  /** Set once when a hold fills the button. Clear it after reading. */
  filled: boolean;
  /** One hold approves once, even if the finger stays down. */
  spent: boolean;
  seed: number;
};

export const DROP_COUNT = 12;
export const COLUMN_COUNT = 24;
const HIDDEN = -34;
const FALL = 1050;
const LAST = COLUMN_COUNT - 1;
const BEAD = 0;
const THREAD = 1;
const SPLASH = 2;
const FIRST_NODE = 3;
const NODE_COUNT = DROP_COUNT - FIRST_NODE;
const FULL = 1.12;
const RESTING_LEVEL = 0.24;

function clamp(value: number, low: number, high: number): number {
  "worklet";
  return Math.min(high, Math.max(low, value));
}

/** Seeded, so scenarios and tests repeat exactly. */
function random(state: LiquidState, low: number, high: number): number {
  "worklet";
  state.seed = (state.seed * 16807) % 2147483647;
  return low + (state.seed / 2147483647) * (high - low);
}

function createSurface(): Surface {
  "worklet";
  return {
    height: new Array<number>(COLUMN_COUNT).fill(0),
    velocity: new Array<number>(COLUMN_COUNT).fill(0),
  };
}

export function createLiquid(seed = 48271): LiquidState {
  "worklet";
  const drops: Drop[] = [];
  for (let index = 0; index < DROP_COUNT; index += 1)
    drops.push({
      now: [0, 0, 0, 0, HIDDEN],
      velocity: [0, 0, 0, 0, 0],
      goal: [0, 0, 0, 0, HIDDEN],
      free: true,
      keepsVolume: true,
    });
  const wobble: { x: number; velocity: number }[] = [];
  for (let index = 0; index < NODE_COUNT; index += 1)
    wobble.push({ x: 0, velocity: 0 });
  return {
    drops,
    middle: createSurface(),
    body: createSurface(),
    pool: createSurface(),
    phase: "idle",
    time: 0,
    gravityX: 0,
    gravityY: 1,
    lean: 0,
    leanVelocity: 0,
    flying: [],
    wobble,
    done: 0,
    line: -1,
    gust: 0,
    level: 0,
    levelVelocity: 0,
    touch: 0.5,
    touchVelocity: 0,
    wasHeld: false,
    filled: false,
    spent: false,
    seed,
  };
}

/** Lets a drop travel to a shape on its springs. */
function aim(
  drop: Drop,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  radius: number,
  keepsVolume = true,
): void {
  "worklet";
  const { goal } = drop;
  goal[0] = ax;
  goal[1] = ay;
  goal[2] = bx;
  goal[3] = by;
  goal[4] = radius;
  drop.keepsVolume = keepsVolume;
  drop.free = false;
}

/** Places a drop exactly, for motion that is already physical. */
function place(
  drop: Drop,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  radius: number,
  keepsVolume = true,
): void {
  "worklet";
  aim(drop, ax, ay, bx, by, radius, keepsVolume);
  for (let index = 0; index < 5; index += 1) {
    drop.now[index] = drop.goal[index]!;
    drop.velocity[index] = 0;
  }
  drop.free = true;
}

/** Radius after stretching, with the area of the drop unchanged. */
export function stretchedRadius(drop: Drop): number {
  "worklet";
  const radius = drop.now[4]!;
  if (radius <= 0 || !drop.keepsVolume) return radius;
  const length = Math.hypot(
    drop.now[0]! - drop.now[2]!,
    drop.now[1]! - drop.now[3]!,
  );
  return (
    (Math.sqrt(length * length + Math.PI * Math.PI * radius * radius) -
      length) /
    Math.PI
  );
}

function poke(surface: Surface, at: number, push: number, width: number): void {
  "worklet";
  for (let index = 0; index < COLUMN_COUNT; index += 1) {
    const distance = (index / LAST - at) / width;
    surface.velocity[index]! += push * Math.exp(-distance * distance);
  }
}

function heightAt(surface: Surface, at: number): number {
  "worklet";
  const position = clamp(at, 0, 1) * LAST;
  const index = Math.min(LAST - 1, Math.floor(position));
  const left = surface.height[index]!;
  return left + (surface.height[index + 1]! - left) * (position - index);
}

/**
 * Advances one surface. `tilt` is the slope, per column, that gravity wants.
 * It enters through the walls, so the surface sloshes there instead of
 * snapping to the new angle.
 */
function flow(
  surface: Surface,
  dt: number,
  tension: number,
  pull: number,
  drag: number,
  tilt: number,
  pinned: boolean,
  force: number[],
): void {
  "worklet";
  const { height, velocity } = surface;
  const steps = 4;
  const h = dt / steps;
  for (let step = 0; step < steps; step += 1) {
    for (let index = 0; index < COLUMN_COUNT; index += 1) {
      const current = height[index]!;
      const left = index > 0 ? height[index - 1]! : pinned ? 0 : current + tilt;
      const right =
        index < LAST ? height[index + 1]! : pinned ? 0 : current - tilt;
      const level = current + tilt * (index - LAST / 2);
      velocity[index]! +=
        (tension * (left + right - 2 * current) -
          pull * level +
          force[index]! -
          drag * velocity[index]!) *
        h;
    }
    for (let index = 0; index < COLUMN_COUNT; index += 1)
      height[index]! += velocity[index]! * h;
  }
  if (pinned) return;
  let mean = 0;
  for (let index = 0; index < COLUMN_COUNT; index += 1)
    mean += height[index]! / COLUMN_COUNT;
  for (let index = 0; index < COLUMN_COUNT; index += 1) height[index]! -= mean;
}

function still(surface: Surface): void {
  "worklet";
  surface.height.fill(0);
  surface.velocity.fill(0);
}

function feelGravity(
  state: LiquidState,
  scene: LiquidScene,
  input: LiquidInput,
  dt: number,
): void {
  "worklet";
  const follow = 1 - Math.exp(-dt * 16);
  const x = scene.reducedMotion ? 0 : clamp(input.gravityX, -1.6, 1.6);
  const y = scene.reducedMotion ? 1 : clamp(input.gravityY, -1.6, 1.6);
  state.gravityX += (x - state.gravityX) * follow;
  state.gravityY += (y - state.gravityY) * follow;
  for (let step = 0; step < 3; step += 1) {
    state.leanVelocity +=
      (((clamp(state.gravityX, -1, 1) * 7 - state.lean) * 150 -
        state.leanVelocity * (4 + scene.thickness * 8)) *
        dt) /
      3;
    state.lean += (state.leanVelocity * dt) / 3;
  }
}

function hideFrom(state: LiquidState, first: number): void {
  "worklet";
  for (let index = first; index < DROP_COUNT; index += 1) {
    const { now } = state.drops[index]!;
    aim(state.drops[index]!, now[0]!, now[1]!, now[2]!, now[3]!, HIDDEN);
  }
}

/** Turns the wave into drops of the same shape, ready to pinch apart. */
function breakRibbon(state: LiquidState, scene: LiquidScene): void {
  "worklet";
  const { ribbon } = state;
  const y = scene.wave?.y;
  if (!ribbon || y === undefined) return;
  const width = ribbon.right - ribbon.left;
  for (let index = 0; index < DROP_COUNT; index += 1) {
    const from = index / DROP_COUNT;
    const to = (index + 1) / DROP_COUNT;
    place(
      state.drops[index]!,
      ribbon.left + width * from,
      y + heightAt(state.middle, from),
      ribbon.left + width * to,
      y + heightAt(state.middle, to),
      3.4,
      false,
    );
    state.drops[index]!.free = false;
  }
}

function enterPhase(state: LiquidState, scene: LiquidScene): void {
  "worklet";
  if (state.phase === "thinking") breakRibbon(state, scene);
  if (state.phase === "answering" && state.line % 2 === 1) {
    // Later phases expect the drop that followed the text to come first.
    const [first, second] = state.drops;
    state.drops[0] = second!;
    state.drops[1] = first!;
  }
  // Approval and completion share one button, so its liquid carries over.
  const keepsPool =
    (state.phase === "approval" || state.phase === "complete") &&
    (scene.phase === "approval" || scene.phase === "complete");
  state.phase = scene.phase;
  state.time = 0;
  state.ribbon = undefined;
  state.transfer = undefined;
  state.flying = [];
  state.gust = 0;
  state.line = -1;
  state.done = scene.steps?.done ?? 0;
  for (const node of state.wobble) {
    node.x = 0;
    node.velocity = 0;
  }
  if (scene.phase === "thinking") {
    still(state.middle);
    still(state.body);
  }
  if (!keepsPool) {
    state.fall = undefined;
    still(state.pool);
    state.level = 0;
    state.levelVelocity = 0;
  }
}

function stepThinking(
  state: LiquidState,
  scene: LiquidScene,
  dt: number,
  force: number[],
): void {
  "worklet";
  const { wave, source, thickness } = scene;
  if (!wave || wave.width <= 0) return;
  const main = state.drops[BEAD]!;
  const thread = state.drops[THREAD]!;
  const spread = clamp(
    source ? source.x : wave.x + wave.width / 2,
    wave.x + 24,
    Math.max(wave.x + 24, wave.x + wave.width - 24),
  );
  hideFrom(state, SPLASH);

  if (!state.ribbon) {
    if (source && !scene.reducedMotion) {
      // Swell on the edge, sag, thin to a thread, and let go.
      const fall = (state.fall ??= {
        x: spread,
        y: source.y - 3,
        vx: 0,
        vy: 0,
        hang: 0.42,
        landed: false,
      });
      if (fall.hang > 0) {
        fall.hang -= dt;
        const grown = 1 - Math.max(0, fall.hang) / 0.42;
        fall.y = source.y - 3 + grown * grown * 12;
        place(main, spread, fall.y, spread, fall.y, 2 + grown * 5);
        place(
          thread,
          spread,
          source.y - 4,
          spread,
          fall.y,
          4.2 * (1 - grown * 0.55),
          false,
        );
        return;
      }
      fall.vy += FALL * dt;
      fall.y += fall.vy * dt;
      const stretch = Math.min(16, fall.vy * 0.03);
      const recoil = (fall.y - source.y) / 26;
      place(main, spread, fall.y, spread, fall.y - stretch, 7);
      place(
        thread,
        spread,
        source.y - 5,
        spread,
        source.y - 5 + recoil * 9,
        Math.max(HIDDEN, 2.4 - recoil * 7),
        false,
      );
      if (fall.y < wave.y) return;
      state.fall = undefined;
    }
    const start = scene.reducedMotion ? wave.width / 2 : 7;
    state.ribbon = {
      left: scene.reducedMotion ? wave.x : spread - start,
      right: scene.reducedMotion ? wave.x + wave.width : spread + start,
      leftVelocity: scene.reducedMotion ? 0 : -250,
      rightVelocity: scene.reducedMotion ? 0 : 250,
      energy: 0,
    };
    if (!scene.reducedMotion) {
      poke(state.middle, 0.5, 170, 0.16);
      poke(state.body, 0.5, -60, 0.12);
    }
  }

  const { ribbon } = state;
  place(main, spread, wave.y, spread, wave.y, HIDDEN);
  place(thread, spread, wave.y, spread, wave.y, HIDDEN);
  const drift = state.lean * 1.5;
  const drag = 8 + thickness * 7;
  ribbon.leftVelocity +=
    ((wave.x + drift - ribbon.left) * 95 - ribbon.leftVelocity * drag) * dt;
  ribbon.rightVelocity +=
    ((wave.x + wave.width + drift - ribbon.right) * 95 -
      ribbon.rightVelocity * drag) *
    dt;
  ribbon.left += ribbon.leftVelocity * dt;
  ribbon.right += ribbon.rightVelocity * dt;
  const width = Math.max(1, ribbon.right - ribbon.left);
  const rough = scene.reducedMotion
    ? 0
    : 0.25 + clamp(scene.energy, 0, 1) * 1.35;
  ribbon.energy += (rough - ribbon.energy) * Math.min(1, dt * 2.2);
  const energy = ribbon.energy;
  if (scene.reducedMotion) {
    still(state.middle);
    still(state.body);
    return;
  }

  const time = state.time;
  for (let index = 0; index < COLUMN_COUNT; index += 1) {
    const at = index / LAST;
    force[index] =
      energy *
      (1050 * Math.sin(at * 5.6 - time * 3.1) +
        260 * Math.sin(at * 9 + time * 4.3));
  }
  const viscosity = 1.1 + thickness * 4.6;
  flow(state.middle, dt, 1808, 70, viscosity, 0, true, force);
  for (let index = 0; index < COLUMN_COUNT; index += 1) {
    const at = index / LAST;
    force[index] =
      energy * Math.sin(Math.PI * at) * 420 * Math.sin(at * 7 - time * 3.6);
  }
  const bodyTilt = (-clamp(state.gravityX, -1, 1) * 13) / LAST;
  flow(state.body, dt, 1250, 90, viscosity * 1.2, bodyTilt, false, force);

  state.gust -= dt;
  if (state.gust < 0 && energy > 0.1) {
    state.gust = random(state, 0.12, 0.34);
    const side = random(state, 0, 1) < 0.5 ? -1 : 1;
    poke(
      state.middle,
      random(state, 0.15, 0.85),
      random(state, 60, 190) * energy * side,
      random(state, 0.05, 0.11),
    );
    if (energy > 0.4 && state.flying.length < 2 && random(state, 0, 1) < 0.34) {
      const at = random(state, 0.24, 0.76);
      const used = state.flying.some((item) => item.drop === SPLASH);
      state.flying.push({
        drop: used ? SPLASH + 1 : SPLASH,
        x: ribbon.left + width * at,
        y: wave.y + heightAt(state.middle, at),
        vx: random(state, -26, 26),
        vy: -random(state, 150, 215) * Math.sqrt(energy),
        radius: random(state, 3.2, 4.8),
      });
      poke(state.middle, at, -120, 0.06);
    }
  }
  state.flying = state.flying.filter((item) => {
    item.vy += 640 * Math.max(0.5, state.gravityY) * dt;
    item.vx += 640 * state.gravityX * dt;
    item.x += item.vx * dt;
    item.y += item.vy * dt;
    const at = (item.x - ribbon.left) / width;
    const surface = wave.y + heightAt(state.middle, at);
    const drop = state.drops[item.drop]!;
    if ((item.vy > 0 && item.y >= surface - 1) || item.y > surface + 40) {
      poke(state.middle, at, item.vy * 1.15, 0.06);
      poke(state.body, at, -46, 0.06);
      place(drop, item.x, surface, item.x, surface, HIDDEN);
      return false;
    }
    place(
      drop,
      item.x,
      item.y,
      item.x - item.vx * 0.03,
      item.y + clamp(-item.vy * 0.05, -9, 11),
      item.radius,
    );
    return true;
  });
}

function stepWorking(state: LiquidState, scene: LiquidScene, dt: number): void {
  "worklet";
  const { steps, thickness, reducedMotion } = scene;
  if (!steps || steps.centers.length === 0) return;
  const count = steps.centers.length;
  const done = clamp(steps.done, 0, count);
  // Long lists keep the liquid on the steps around the active one.
  const first = clamp(
    done - NODE_COUNT + 3,
    0,
    Math.max(0, count - NODE_COUNT),
  );
  const x = steps.x + state.lean * 0.75;
  const jiggle = (step: number, push: number) => {
    const node = state.wobble[step - first];
    if (node && !reducedMotion) node.velocity += push;
  };

  if (done !== state.done) {
    if (done > state.done && done < count && !reducedMotion)
      state.transfer = {
        to: done,
        y: steps.centers[done - 1]!,
        velocity: 0,
        age: 0,
        landed: false,
        snapped: false,
      };
    else {
      state.transfer = undefined;
      jiggle(Math.min(done, count - 1), 60);
    }
    state.done = done;
  }

  const { transfer } = state;
  const beadDrop = state.drops[BEAD]!;
  const threadDrop = state.drops[THREAD]!;
  const splashDrop = state.drops[SPLASH]!;
  const rest = steps.centers[Math.min(done, count - 1)]!;
  let grown = done;
  if (transfer) {
    const from = steps.centers[transfer.to - 1]!;
    const to = steps.centers[transfer.to]!;
    transfer.age += dt;
    if (!transfer.landed) {
      // Sag slowly at first, then let gravity win.
      transfer.velocity += (transfer.age < 0.22 ? 170 : FALL) * dt;
      transfer.y += transfer.velocity * dt;
      const travelled = (transfer.y - from) / Math.max(1, to - from);
      const sway =
        Math.sin(Math.PI * clamp(travelled, 0, 1)) * state.gravityX * 20;
      place(
        beadDrop,
        x + sway,
        transfer.y,
        x + sway * 0.7,
        transfer.y - Math.min(15, transfer.velocity * 0.035),
        2.6 + 4 * clamp(travelled * 2.2, 0, 1),
      );
      place(
        threadDrop,
        x,
        from,
        x + sway,
        transfer.y,
        5 * Math.pow(clamp(1 - travelled, 0, 1), 1.1) - 0.4,
        false,
      );
      if (!transfer.snapped && travelled > 0.62) {
        transfer.snapped = true;
        transfer.bead = {
          y: (from + transfer.y) / 2 + 3,
          velocity: transfer.velocity * 0.35,
        };
        jiggle(transfer.to - 1, -120);
      }
      if (transfer.y >= to - 2) {
        transfer.landed = true;
        jiggle(transfer.to, -150 - scene.energy * 90);
      }
      grown = transfer.landed ? done : transfer.to - 1;
    }
    if (transfer.snapped) place(threadDrop, x, from, x, from, HIDDEN, false);
    if (transfer.landed) place(beadDrop, x, to, x, to, HIDDEN);
    if (transfer.bead) {
      const { bead } = transfer;
      bead.velocity += FALL * 0.7 * dt;
      bead.y += bead.velocity * dt;
      place(splashDrop, x, bead.y, x, bead.y - 3, 2.3);
      if (bead.y > to - 6) {
        jiggle(transfer.to, -42);
        transfer.bead = undefined;
      }
    }
    if (!transfer.bead) aim(splashDrop, x, to, x, to, HIDDEN);
  } else {
    aim(beadDrop, x, rest, x, rest, HIDDEN);
    aim(threadDrop, x, rest, x, rest, HIDDEN);
    aim(splashDrop, x, rest, x, rest, HIDDEN);
  }

  state.gust -= dt;
  if (state.gust < 0 && done < count) {
    state.gust = random(state, 0.25, 0.6);
    jiggle(
      Math.min(grown, count - 1),
      random(state, -1, 1) * (28 + scene.energy * 70),
    );
  }
  for (let index = 0; index < NODE_COUNT; index += 1) {
    const step = first + index;
    const drop = state.drops[FIRST_NODE + index]!;
    if (step >= count) {
      aim(drop, x, rest, x, rest, HIDDEN);
      continue;
    }
    const node = state.wobble[index]!;
    for (let part = 0; part < 3; part += 1) {
      node.velocity +=
        ((-340 * node.x - (2.6 + thickness * 8) * node.velocity) * dt) / 3;
      node.x += (node.velocity * dt) / 3;
    }
    if (reducedMotion) node.x = 0;
    const stretch = clamp(node.x, -7, 7);
    const giving =
      transfer && !transfer.snapped && step === transfer.to - 1
        ? 8.6 - 2.2 * clamp(transfer.age / 0.35, 0, 1)
        : 0;
    const radius = giving || (step < grown ? 6.4 : step === grown ? 8.6 : 3.1);
    const pull = clamp(state.gravityX, -1, 1) * radius * 0.55;
    const y = steps.centers[step]!;
    aim(
      drop,
      x - Math.max(0, -stretch) - pull * 0.4,
      y - Math.max(0, stretch),
      x + Math.max(0, -stretch) + pull,
      y + Math.max(0, stretch),
      radius,
    );
  }
}

function stepAnswering(state: LiquidState, scene: LiquidScene): void {
  "worklet";
  const { cursor, reducedMotion } = scene;
  if (!cursor) return;
  const main = (cursor.line % 2) as 0 | 1;
  const drop = state.drops[main]!;
  const other = state.drops[1 - main]!;
  for (let index = SPLASH; index < DROP_COUNT; index += 1)
    aim(state.drops[index]!, cursor.x, cursor.y, cursor.x, cursor.y, HIDDEN);
  if (state.line !== cursor.line) {
    // A new line gets a new drop, so nothing sweeps back across the text.
    if (state.line >= 0)
      place(drop, cursor.x - 6, cursor.y, cursor.x - 6, cursor.y, -3);
    state.line = cursor.line;
  }
  aim(
    other,
    other.now[0]!,
    other.now[1]!,
    other.now[2]!,
    other.now[3]!,
    HIDDEN,
  );
  const lag = reducedMotion
    ? 0
    : clamp((cursor.x - drop.now[0]!) * 0.5, -3, 10) - state.lean * 0.3;
  const bob = reducedMotion ? 0 : Math.sin(state.time * 8.3) * 0.9;
  aim(
    drop,
    cursor.x + 1.5,
    cursor.y + bob,
    cursor.x - 1.5 - lag,
    cursor.y - bob,
    7,
  );
}

function spray(
  state: LiquidState,
  x: number,
  y: number,
  count: number,
  power: number,
): void {
  "worklet";
  let made = 0;
  for (let index = SPLASH; index < DROP_COUNT && made < count; index += 1) {
    if (state.flying.some((item) => item.drop === index)) continue;
    const side = made - (count - 1) / 2;
    state.flying.push({
      drop: index,
      x: x + side * random(state, 3, 12),
      y: y + random(state, 0, 9),
      vx: side * random(state, 20, 62),
      vy: -power * random(state, 0.45, 1.25),
      radius: random(state, 2.4, 5),
    });
    made += 1;
  }
}

function stepButton(
  state: LiquidState,
  scene: LiquidScene,
  input: LiquidInput,
  dt: number,
  force: number[],
): void {
  "worklet";
  const { button, stop, thickness, reducedMotion } = scene;
  if (!button || button.width <= 0) return;
  const bottom = button.y + button.height;
  const under = bottom + 60;
  const center = button.x + button.width / 2;
  const rest = state.drops[BEAD]!;
  const falling = state.drops[THREAD]!;
  if (stop) aim(rest, stop.x, stop.y, stop.x, stop.y, 2.4);
  else place(rest, center, under, center, under, HIDDEN);

  const fall = (state.fall ??= {
    x: stop ? stop.x : center,
    y: stop ? stop.y : bottom,
    vx: 0,
    vy: 0,
    hang: 0.6,
    landed: !stop || reducedMotion || scene.approved,
  });
  const held = input.held && !scene.approved;
  if (held) fall.landed = true;
  if (!fall.landed && stop) {
    if (fall.hang > 0) {
      fall.hang -= dt;
      const grown = Math.pow(1 - Math.max(0, fall.hang) / 0.6, 2);
      fall.x = stop.x + state.gravityX * grown * 9;
      fall.y = stop.y + grown * 13;
      place(falling, stop.x, stop.y, fall.x, fall.y, 2 + grown * 4.6, false);
    } else {
      fall.vy += FALL * dt;
      fall.vx += FALL * 0.8 * state.gravityX * dt;
      fall.y += fall.vy * dt;
      fall.x = clamp(
        fall.x + fall.vx * dt,
        button.x + 20,
        button.x + button.width - 20,
      );
      place(
        falling,
        fall.x,
        fall.y,
        fall.x - fall.vx * 0.03,
        fall.y - Math.min(20, fall.vy * 0.035),
        7,
      );
      if (fall.y > bottom - 8) {
        const at = (fall.x - button.x) / button.width;
        fall.landed = true;
        state.levelVelocity = 1.5;
        poke(state.pool, at, 240, 0.06);
        poke(state.pool, at + 0.09, -120, 0.06);
        poke(state.pool, at - 0.09, -120, 0.06);
        spray(state, fall.x, bottom - 10, 3, 150);
      }
    }
  }
  if (fall.landed) place(falling, center, under, center, under, HIDDEN);

  if (held && !state.wasHeld) {
    state.touch = input.touch;
    if (!reducedMotion) poke(state.pool, input.touch, 150, 0.08);
  }
  if (!held && state.wasHeld && !scene.approved) {
    state.levelVelocity = -0.5;
    if (!reducedMotion) poke(state.pool, state.touch, 190, 0.12);
  }
  state.wasHeld = held;
  if (!input.held) state.spent = false;
  if (held) {
    state.touchVelocity = clamp(
      state.touchVelocity + (input.touch - state.touch) * 9,
      -3,
      3,
    );
    state.touch = input.touch;
    // Fill at a constant rate, so the hold always takes the promised time.
    state.levelVelocity =
      (FULL - RESTING_LEVEL) / Math.max(0.2, scene.holdDurationMs / 1000);
    state.level =
      Math.max(state.level, RESTING_LEVEL) + state.levelVelocity * dt;
    if (state.spent) state.level = FULL;
    else if (state.level >= FULL) {
      state.level = FULL;
      state.spent = true;
      state.filled = true;
      state.levelVelocity = 0;
      if (!reducedMotion)
        spray(
          state,
          button.x + button.width * clamp(input.touch, 0.12, 0.88),
          button.y + 8,
          6,
          285,
        );
    }
  } else {
    const goal = scene.approved ? FULL + 0.04 : fall.landed ? RESTING_LEVEL : 0;
    if (reducedMotion) {
      state.level += (goal - state.level) * Math.min(1, dt * 8);
      state.levelVelocity = 0;
    } else {
      state.levelVelocity +=
        ((goal - state.level) * 62 -
          state.levelVelocity * (3.4 + thickness * 5)) *
        dt;
      state.level = Math.max(0, state.level + state.levelVelocity * dt);
    }
  }
  if (reducedMotion) {
    still(state.pool);
    state.flying = [];
  } else {
    for (let index = 0; index < COLUMN_COUNT; index += 1) {
      const at = index / LAST;
      const near = (at - state.touch) / 0.1;
      force[index] =
        (held
          ? -1500 * Math.exp(-near * near) -
            state.touchVelocity * (at - 0.5) * 2600
          : 0) +
        Math.sin(at * 8 + state.time * 3.2) * 24;
    }
    const slope = clamp(
      state.gravityX / Math.max(Math.abs(state.gravityY), 0.22),
      -2.4,
      2.4,
    );
    const drag = (1.1 + thickness * 4.6) * (scene.approved ? 1.8 : 0.62);
    flow(
      state.pool,
      dt,
      1460,
      26,
      drag,
      (slope * button.width) / LAST,
      false,
      force,
    );
    state.touchVelocity *= Math.exp(-dt * 7);
    state.gust -= dt;
    if (held && state.gust < 0) {
      state.gust = random(state, 0.05, 0.16);
      poke(
        state.pool,
        clamp(state.touch + random(state, -0.2, 0.2), 0, 1),
        random(state, -1, 1) * (60 + scene.energy * 150),
        0.06,
      );
    }
  }

  const top = Math.max(button.y + 8, bottom - state.level * button.height);
  state.flying = state.flying.filter((item) => {
    item.vy += 900 * dt;
    item.vx += 900 * state.gravityX * dt;
    item.x += item.vx * dt;
    item.y += item.vy * dt;
    if (item.vy > 0 && item.y > top) {
      const at = clamp((item.x - button.x) / button.width, 0, 1);
      poke(state.pool, at, item.vy * 0.35, 0.05);
      return false;
    }
    place(
      state.drops[item.drop]!,
      item.x,
      item.y,
      item.x - item.vx * 0.03,
      item.y - item.vy * 0.03,
      item.radius,
    );
    return true;
  });
  for (let index = SPLASH; index < DROP_COUNT; index += 1)
    if (!state.flying.some((item) => item.drop === index))
      place(state.drops[index]!, center, under, center, under, HIDDEN);
}

function springDrops(
  state: LiquidState,
  thickness: number,
  reducedMotion: boolean,
  dt: number,
): void {
  "worklet";
  const stiffness = reducedMotion ? 900 : 400 - thickness * 250;
  const ratio = reducedMotion ? 1 : 0.36 + thickness * 0.42;
  const damping = 2 * Math.sqrt(stiffness) * ratio;
  const h = dt / 3;
  for (const drop of state.drops) {
    if (drop.free) continue;
    for (let step = 0; step < 3; step += 1)
      for (let index = 0; index < 5; index += 1) {
        // The tail trails a little, which is what stretches a moving drop.
        const trail =
          state.phase !== "answering" && (index === 2 || index === 3) ? 0.7 : 1;
        drop.velocity[index]! +=
          ((drop.goal[index]! - drop.now[index]!) * stiffness * trail -
            drop.velocity[index]! * damping * Math.sqrt(trail)) *
          h;
        drop.now[index]! += drop.velocity[index]! * h;
      }
  }
}

function liquidFrame(
  state: LiquidState,
  scene: LiquidScene,
  input: LiquidInput,
  dt: number,
): void {
  "worklet";
  if (state.phase !== scene.phase) enterPhase(state, scene);
  state.time += dt;
  feelGravity(state, scene, input, dt);
  const force = new Array<number>(COLUMN_COUNT).fill(0);
  if (scene.phase === "thinking") stepThinking(state, scene, dt, force);
  else if (scene.phase === "working") stepWorking(state, scene, dt);
  else if (scene.phase === "answering") stepAnswering(state, scene);
  else if (scene.phase === "approval" || scene.button)
    stepButton(state, scene, input, dt, force);
  else if (scene.phase === "complete" && scene.stop) {
    // The last drop stays behind as the full stop.
    const { x, y } = scene.stop;
    aim(state.drops[BEAD]!, x, y, x, y, 2.4);
    hideFrom(state, THREAD);
  } else hideFrom(state, BEAD);
  springDrops(state, scene.thickness, scene.reducedMotion, dt);
}

/** Advances the liquid by `seconds`. Mutates and returns `state`. */
export function stepLiquid(
  state: LiquidState,
  scene: LiquidScene,
  input: LiquidInput,
  seconds: number,
): LiquidState {
  "worklet";
  // Small steps keep the springs stable, and as many as the frame needs, so a
  // slow device drops frames instead of running in slow motion.
  let rest = clamp(seconds, 0.001, 0.5);
  while (rest > 0.0001) {
    const dt = Math.min(rest, 0.034);
    liquidFrame(state, scene, input, dt);
    rest -= dt;
  }
  return state;
}

/**
 * Finds the offset that keeps the same amount of liquid in the button however
 * far it is tilted. Returns how much is visible in each column.
 */
export function poolColumns(state: LiquidState, height: number): number[] {
  "worklet";
  const result = new Array<number>(COLUMN_COUNT).fill(0);
  if (state.level <= 0) return result;
  let offset = state.level * height;
  if (state.level < 1.02) {
    const wanted = Math.max(0, state.level) * height * COLUMN_COUNT;
    let low = -600;
    let high = 600;
    for (let step = 0; step < 18; step += 1) {
      offset = (low + high) / 2;
      let volume = 0;
      for (let index = 0; index < COLUMN_COUNT; index += 1)
        volume += clamp(offset - state.pool.height[index]!, 0, height);
      if (volume < wanted) low = offset;
      else high = offset;
    }
  } else offset += 1200 * (state.level - 1.02);
  for (let index = 0; index < COLUMN_COUNT; index += 1)
    result[index] = offset - state.pool.height[index]!;
  return result;
}
