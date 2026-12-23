/**
 * The robot's mind and body. Feet plant on the ground and everything above
 * them hangs off springs, so it walks at the speed of the text instead of
 * playing a loop. Every function is a worklet without React or Skia.
 *
 * Positions run from the start of the line, so right-to-left text only needs
 * the finished drawing mirrored.
 *
 * Worklets are not hoisted. Keep each function above the ones that call it.
 */

export type RobotPhase =
  | "idle"
  | "thinking"
  | "working"
  | "answering"
  | "listing"
  | "approval"
  | "complete";

export type RobotLine = {
  x: number;
  /** Where the robot's feet stand on this line. */
  floor: number;
  width: number;
  /** Offset of the line in the text, and how many characters it holds. */
  start: number;
  length: number;
};
export type RobotRow = {
  left: number;
  labelRight: number;
  right: number;
  y: number;
};

export type RobotScene = {
  phase: RobotPhase;
  width: number;
  /** Distance from the reply to where the robot is out of sight. */
  edge: number;
  /** 1 is 30 points tall. */
  size: number;
  reducedMotion: boolean;
  track?: { left: number; right: number; floor: number };
  lines: RobotLine[];
  /** Offsets where words end, so a word never appears in halves. */
  wordEnds: number[];
  /** Lines it walks before leaving a long answer in peace. */
  walkLines: number;
  steps: RobotRow[];
  done: number;
  items: RobotRow[];
  button?: { x: number; y: number; width: number; height: number };
  approved: boolean;
  holdDurationMs: number;
};

export type RobotInput = {
  gravityX: number;
  gravityY: number;
  held: boolean;
};

type Foot = {
  x: number;
  lift: number;
  swing: number;
  from: number;
  time: number;
};
type Leap = {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  height: number;
  time: number;
  elapsed: number;
  flips: number;
};
export type RobotBit = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  angle: number;
  spin: number;
  life: number;
  full: number;
  /** -1 is dust, otherwise a confetti color. */
  color: number;
};
export type RobotMood = "normal" | "happy" | "worry" | "focus";
type Spring = { value: number; velocity: number };

export type RobotState = {
  phase: RobotPhase;
  time: number;
  since: number;
  visible: boolean;
  x: number;
  y: number;
  velocity: number;
  push: number;
  face: number;
  turn: number;
  feet: [Foot, Foot];
  lean: Spring;
  headX: Spring;
  headY: Spring;
  antenna: Spring;
  squash: Spring;
  spin: number;
  leap?: Leap;
  arms: [number, number];
  armGoals: [number, number];
  look: [number, number];
  lookGoal: [number, number];
  mood: RobotMood;
  blink: number;
  pace: number;
  /** Text. */
  line: number;
  away: boolean;
  shown: number;
  /** Torch. */
  torch: number;
  torchOn: boolean;
  beam: number;
  aimX: Spring;
  aimY: Spring;
  light: number;
  room: number;
  row: number;
  sweep: "find" | "sweep" | "move" | "off";
  /** Two per row: the label, then the detail. */
  lit: number;
  /** Button. */
  onButton: boolean;
  progress: number;
  dip: Spring;
  cheers: number;
  spent: boolean;
  /** Set once when a hold completes. Clear it after reading. */
  filled: boolean;
  resting: number;
  asleep: boolean;
  gravityX: number;
  bits: RobotBit[];
  seed: number;
};

const TAU = Math.PI * 2;
const HALF_STANCE = 2.6;

function clamp(value: number, low = 0, high = 1): number {
  "worklet";
  return Math.min(high, Math.max(low, value));
}
function mix(from: number, to: number, amount: number): number {
  "worklet";
  return from + (to - from) * amount;
}
function ease(amount: number): number {
  "worklet";
  return amount < 0.5
    ? 2 * amount * amount
    : 1 - Math.pow(2 - 2 * amount, 2) / 2;
}
/** Seeded, so scenarios and tests repeat exactly. */
function random(state: RobotState, low: number, high: number): number {
  "worklet";
  state.seed = (state.seed * 16807) % 2147483647;
  return low + (state.seed / 2147483647) * (high - low);
}
function pull(
  spring: Spring,
  goal: number,
  stiffness: number,
  ratio: number,
  dt: number,
): void {
  "worklet";
  for (let step = 0; step < 2; step += 1) {
    spring.velocity +=
      (((goal - spring.value) * stiffness -
        spring.velocity * 2 * Math.sqrt(stiffness) * ratio) *
        dt) /
      2;
    spring.value += (spring.velocity * dt) / 2;
  }
}

export function createRobot(seed = 48271): RobotState {
  "worklet";
  const spring = (value = 0): Spring => ({ value, velocity: 0 });
  const foot = (): Foot => ({ x: 0, lift: 0, swing: 1, from: 0, time: 0.1 });
  return {
    phase: "idle",
    time: 0,
    since: 0,
    visible: false,
    x: 0,
    y: 0,
    velocity: 0,
    push: 0,
    face: 1,
    turn: 1,
    feet: [foot(), foot()],
    lean: spring(),
    headX: spring(),
    headY: spring(),
    antenna: spring(),
    squash: spring(1),
    spin: 0,
    arms: [0.3, -0.3],
    armGoals: [0.3, -0.3],
    look: [0, 0],
    lookGoal: [0, 0],
    mood: "normal",
    blink: 2,
    pace: 0,
    line: -1,
    away: false,
    shown: 0,
    torch: 0,
    torchOn: false,
    beam: Math.PI / 2,
    aimX: spring(),
    aimY: spring(),
    light: 0,
    room: 0,
    row: 0,
    sweep: "find",
    lit: 0,
    onButton: false,
    progress: 0,
    dip: spring(),
    cheers: 0,
    spent: false,
    filled: false,
    resting: 0,
    asleep: false,
    gravityX: 0,
    bits: [],
    seed,
  };
}

function place(state: RobotState, x: number, y: number, size: number): void {
  "worklet";
  state.x = x;
  state.y = y;
  state.velocity = 0;
  state.push = 0;
  state.leap = undefined;
  state.spin = 0;
  state.feet.forEach((foot, index) => {
    foot.x = x + (index ? HALF_STANCE : -HALF_STANCE) * size;
    foot.swing = 1;
    foot.lift = 0;
  });
}

/** Heads for a spot, slowing as it arrives. */
function walkTo(state: RobotState, x: number, speed: number, dt: number): void {
  "worklet";
  const wanted = clamp((x - state.x) * 7.4, -speed, speed);
  const change = (wanted - state.velocity) * Math.min(1, dt * 11);
  state.velocity += change;
  state.push = change / dt;
}

function leapTo(
  state: RobotState,
  x: number,
  y: number,
  height: number,
  flips: number,
): void {
  "worklet";
  const rise = Math.max(8, height);
  state.leap = {
    x0: state.x,
    y0: state.y,
    x1: x,
    y1: y,
    height: rise,
    time: clamp(
      0.34 +
        Math.sqrt(Math.abs(y - state.y) + rise) * 0.017 +
        Math.abs(x - state.x) * 0.0004,
      0.4,
      0.78,
    ),
    // Starts below zero: it crouches before it takes off.
    elapsed: -0.17,
    flips,
  };
}

function landed(state: RobotState, force: number): void {
  "worklet";
  state.squash.velocity -= 7 * force;
  state.headY.velocity += 60 * force;
  state.antenna.velocity += random(state, -9, 9) * force;
  if (state.onButton) state.dip.velocity += 130 * force;
  for (let index = 0; index < 5 * force; index += 1)
    state.bits.push({
      x: state.x + random(state, -5, 5),
      y: state.y - 1,
      vx: random(state, -42, 42),
      vy: random(state, -34, -8),
      size: random(state, 1, 2.2),
      angle: 0,
      spin: 0,
      life: 0.42,
      full: 0.42,
      color: -1,
    });
}

function moveBody(state: RobotState, size: number, dt: number): void {
  "worklet";
  const { leap, feet } = state;
  if (leap) {
    leap.elapsed += dt;
    state.velocity = 0;
    state.push = 0;
    if (leap.elapsed < 0) {
      pull(state.squash, 0.7, 900, 0.8, dt);
      state.face = Math.sign(leap.x1 - leap.x0) || state.face;
    } else {
      const at = Math.min(1, leap.elapsed / leap.time);
      const before = state.y;
      state.x = mix(leap.x0, leap.x1, at);
      state.y =
        mix(leap.y0, leap.y1, at * at * 0.55 + at * 0.45) -
        4 * leap.height * at * (1 - at);
      const fall = (state.y - before) / dt;
      state.spin = leap.flips * ease(clamp((at - 0.08) / 0.8)) * TAU;
      pull(
        state.squash,
        1 + clamp(Math.abs(fall) * 0.0007, 0, 0.2),
        500,
        0.6,
        dt,
      );
      state.antenna.velocity -= fall * 0.0022;
      state.headY.velocity -= fall * 0.03;
      feet.forEach((foot, index) => {
        foot.x = state.x + (index ? 2.4 : -2.4) * size;
        foot.swing = 1;
        foot.lift = 0;
      });
      if (at >= 1) {
        state.leap = undefined;
        state.spin = 0;
        state.y = leap.y1;
        landed(state, clamp(Math.abs(fall) / 420, 0.5, 1.5));
      }
    }
  } else {
    state.x += state.velocity * dt;
    const speed = Math.abs(state.velocity);
    const direction = Math.sign(state.velocity);
    const stride = clamp(speed / 55);
    const reach = 4.7 * size;
    feet.forEach((foot, index) => {
      const other = feet[1 - index]!;
      const stance = (index ? HALF_STANCE : -HALF_STANCE) * size;
      const ahead = mix(stance, direction * reach, stride);
      if (foot.swing >= 1) {
        // A planted foot stays put. Once the body has passed it, it swings.
        foot.lift = 0;
        const late =
          stride > 0.35
            ? -(foot.x - state.x) * direction
            : Math.abs(foot.x - state.x - stance);
        const limit = stride > 0.35 ? reach * 0.8 : 1.5 * size;
        if (late > limit && (other.swing > 0.55 || late > reach * 1.35)) {
          foot.swing = 0;
          foot.from = foot.x - state.x;
          foot.time = clamp((reach * 1.7) / Math.max(speed, 30), 0.045, 0.2);
        }
      }
      if (foot.swing < 1) {
        foot.swing = Math.min(1, foot.swing + dt / foot.time);
        foot.x = state.x + mix(foot.from, ahead, ease(foot.swing));
        foot.lift =
          Math.sin(Math.PI * foot.swing) * (1.5 + stride * 1.6) * size;
      }
    });
    pull(state.squash, 1, 420, 0.34, dt);
    if (speed > 14) state.face = direction;
  }
  state.turn += (state.face - state.turn) * Math.min(1, dt * 13);
  // On a tilted phone it leans to stay upright.
  pull(
    state.lean,
    clamp(state.velocity * 0.0011 + state.push * 0.0001, -0.25, 0.25) -
      clamp(state.gravityX, -0.7, 0.7) * 0.75,
    260,
    0.55,
    dt,
  );
  const lift = (feet[0].lift + feet[1].lift) / 2;
  pull(state.headX, clamp(-state.push * 0.0016, -2, 2), 240, 0.35, dt);
  pull(state.headY, -lift * 0.35, 420, 0.35, dt);
  pull(
    state.antenna,
    clamp(
      -state.velocity * 0.0035 - state.push * 0.0006 + state.gravityX * 0.7,
      -1.1,
      1.1,
    ),
    150,
    0.16,
    dt,
  );
  const follow = Math.min(1, dt * 13);
  for (let index = 0; index < 2; index += 1) {
    const side = index as 0 | 1;
    state.arms[side] += (state.armGoals[side] - state.arms[side]) * follow;
    state.look[side] += (state.lookGoal[side] - state.look[side]) * follow;
  }
  state.torch += ((state.torchOn ? 1 : 0) - state.torch) * Math.min(1, dt * 9);
  state.blink -= dt;
  if (state.blink < 0) state.blink = random(state, 1.4, 4.2);
  state.push *= 0.8;
}

/** Arms swing against the legs, or go up for balance on a tilted phone. */
function swingArms(state: RobotState, size: number): void {
  "worklet";
  const tilted = clamp((Math.abs(state.gravityX) - 0.18) * 4);
  const gait =
    clamp((state.feet[1].x - state.feet[0].x) / (9 * size), -1, 1) *
    0.95 *
    clamp(Math.abs(state.velocity) / 90);
  const wobble = Math.sin(state.time * 11) * 0.25 * tilted;
  state.armGoals[0] = mix(0.25 + gait, -1.7 + wobble, tilted);
  state.armGoals[1] = mix(-0.25 - gait, 1.7 + wobble, tilted);
}

function pose(state: RobotState, left: number, right: number): void {
  "worklet";
  state.armGoals[0] = left;
  state.armGoals[1] = right;
}
function lookAt(state: RobotState, x: number, y: number): void {
  "worklet";
  state.lookGoal[0] = x;
  state.lookGoal[1] = y;
}

/** Steps onto a floor if it is not already standing there. */
function standOn(state: RobotState, x: number, floor: number): boolean {
  "worklet";
  if (state.leap) return false;
  if (Math.abs(state.y - floor) > 6) {
    state.onButton = false;
    leapTo(state, x, floor, 18, 0);
    return false;
  }
  state.y = floor;
  return true;
}

function think(state: RobotState, scene: RobotScene, dt: number): void {
  "worklet";
  const { track, size } = scene;
  if (!track) return;
  if (!standOn(state, clamp(state.x, track.left, track.right), track.floor)) {
    pose(state, -2.4, 2.4);
    return;
  }
  const span = track.right - track.left;
  const stops = [0.1, 0.95, 0.25, 1, 0];
  const goal = track.left + span * stops[state.pace % stops.length]!;
  if (Math.abs(goal - state.x) > 3) {
    walkTo(state, goal, 62, dt);
    swingArms(state, size);
    lookAt(state, 0.4 * state.face, 0.1);
    state.since = 0;
    return;
  }
  walkTo(state, goal, 62, dt);
  state.since += dt;
  // Hand on chin, eyes up.
  lookAt(state, Math.sin(state.time * 1.7) * 0.7, -1);
  if (state.face > 0) pose(state, 0.2, 2.45);
  else pose(state, -2.45, -0.2);
  if (state.since > 0.95) {
    state.pace += 1;
    state.since = 0;
  }
}

function aimAt(
  state: RobotState,
  x: number,
  y: number,
  stiffness: number,
  size: number,
  dt: number,
): void {
  "worklet";
  pull(state.aimX, x, stiffness, 0.72, dt);
  pull(state.aimY, y, 150, 0.62, dt);
  const beam = Math.atan2(
    state.aimY.value - (state.y - 11 * size),
    state.aimX.value - state.x,
  );
  state.beam = beam;
  state.face = state.aimX.value < state.x + 4 ? -1 : 1;
  const near = state.turn >= 0 ? 1 : 0;
  let arm = Math.PI / 2 - beam;
  if (arm > Math.PI) arm -= TAU;
  if (arm < -Math.PI) arm += TAU;
  state.armGoals[near] = arm;
  state.armGoals[near ? 0 : 1] = near ? 0.3 : -0.3;
  lookAt(state, clamp((state.aimX.value - state.x) / 90, -1, 1), 0.95);
}

function work(state: RobotState, scene: RobotScene, dt: number): void {
  "worklet";
  const { track, steps, done, size } = scene;
  if (!track) return;
  const home = track.left + 22 * size;
  if (!standOn(state, home, track.floor)) return;
  walkTo(state, home, 150, dt);
  const row = steps[done];
  state.torchOn = !!row;
  if (!row) {
    state.light = Math.max(0, state.light - dt * 5);
    state.mood = steps.length > 0 ? "happy" : "normal";
    swingArms(state, size);
    lookAt(state, 0, 0);
    return;
  }
  state.mood = "focus";
  if (state.light === 0) {
    state.aimX.value = row.left + 24;
    state.aimY.value = row.y;
  }
  if (state.torch > 0.6) state.light = Math.min(1, state.light + dt * 6);
  // Keeps reading along the active step while it runs.
  const along = 0.5 - 0.5 * Math.cos(state.time * 1.5);
  aimAt(
    state,
    mix(row.left + 24, Math.max(row.left + 25, row.labelRight - 10), along),
    row.y,
    150,
    size,
    dt,
  );
}

/** Follows the text. Returns true once it stands at the full stop. */
function followText(state: RobotState, scene: RobotScene, dt: number): boolean {
  "worklet";
  const { lines, size, width, edge, phase, walkLines } = scene;
  const finishing = phase !== "answering";
  const newest = lines.length - 1;
  const last = lines[newest];
  if (!last) {
    if (scene.track) standOn(state, state.x, scene.track.floor);
    swingArms(state, size);
    return finishing;
  }
  const outside = width + edge + 14 * size;
  const all = last.start + last.length;
  const goal = last.x + last.width + 12 * size;
  state.mood = "normal";
  if (state.away) {
    state.shown = all;
    if (!finishing) return false;
    // Everything is readable, so come back the short way, over blank space.
    state.away = false;
    state.line = newest;
    place(state, outside, last.floor, size);
  }
  if (state.line < 0) {
    state.line = 0;
    const first = lines[0]!;
    leapTo(state, first.x + 4, first.floor, 16, 0);
  }
  if (state.leap) {
    pose(state, -2.2, 2.2);
    return false;
  }
  state.line = Math.min(state.line, newest);
  const line = lines[state.line]!;
  state.y = line.floor;
  const behind = newest - state.line;
  if (behind > 0) {
    walkTo(state, outside + 60, 460 + behind * 120, dt);
    if (state.x > outside - 2) {
      if (state.line >= walkLines - 1 && !finishing) {
        state.away = true;
        state.velocity = 0;
        return false;
      }
      // Off the end of this line and in at the start of the next. If the
      // answer is far ahead, go straight to its newest line.
      const speed = state.velocity;
      state.line = behind > 1 ? newest : state.line + 1;
      const next = lines[state.line]!;
      state.shown = Math.max(state.shown, next.start);
      place(state, -edge - 14 * size, next.floor, size);
      state.velocity = speed;
    }
  } else
    walkTo(
      state,
      goal,
      Math.max(110, Math.min(430, Math.abs(goal - state.x) * 5)),
      dt,
    );
  swingArms(state, size);
  const here = lines[state.line]!;
  const passed = clamp((state.x - 6 * size - here.x) / Math.max(1, here.width));
  const reached = here.start + passed * here.length;
  let shown = state.shown;
  for (const end of scene.wordEnds) {
    if (end > reached + 0.5) break;
    shown = Math.max(shown, end);
  }
  const settled =
    behind === 0 &&
    Math.abs(goal - state.x) < 3 &&
    Math.abs(state.velocity) < 16;
  state.shown = settled ? all : shown;
  if (settled) lookAt(state, finishing ? 0 : -0.8, 0.1);
  else lookAt(state, 0.7 * state.face, 0.1);
  return settled && finishing;
}

/** Lights the list, one row at a time. Returns true when all of it is lit. */
function lightList(state: RobotState, scene: RobotScene, dt: number): boolean {
  "worklet";
  const { items, size } = scene;
  const row = items[state.row];
  // Never keep a finished reply waiting.
  const pace = dt * (scene.phase === "listing" ? 1 : 1.8);
  if (!row) {
    state.light = Math.max(0, state.light - dt * 5);
    if (state.light > 0) return false;
    if (state.torchOn && items.length > 0) state.mood = "happy";
    state.torchOn = false;
    state.sweep = "off";
    pose(state, 0.3, -0.3);
    lookAt(state, 0, 0);
    return state.torch < 0.1;
  }
  state.mood = "focus";
  state.since += pace;
  if (!state.torchOn) {
    state.torchOn = true;
    state.sweep = "find";
    state.since = 0;
    state.aimX = { value: row.left + 24, velocity: 0 };
    state.aimY = { value: row.y, velocity: 0 };
  }
  let x = row.left + 24;
  let stiffness = 150;
  if (state.sweep === "find" || state.sweep === "off") {
    if (state.torch > 0.6) state.light = 1;
    if (state.since > 0.55) {
      state.sweep = "sweep";
      state.since = 0;
    }
  } else if (state.sweep === "sweep") {
    const across = clamp(state.since / 0.72);
    x = mix(
      row.left + 24,
      Math.max(row.left + 25, row.right - 20),
      ease(across),
    );
    stiffness = 420;
    const reach = state.aimX.value + 24;
    if (reach > mix(row.left, row.labelRight, 0.5))
      state.lit = Math.max(state.lit, state.row * 2 + 1);
    if (across >= 1 && (reach > row.right - 14 || state.since > 1.1))
      state.lit = Math.max(state.lit, state.row * 2 + 2);
    if (state.since > 0.98 && state.lit >= state.row * 2 + 2) {
      state.row += 1;
      state.since = 0;
      state.sweep = "move";
    }
  } else if (state.since > 0.4) {
    state.sweep = "sweep";
    state.since = 0;
  }
  aimAt(state, x, row.y, stiffness, size, dt);
  return false;
}

function celebrate(state: RobotState, size: number): void {
  "worklet";
  for (let index = 0; index < 26; index += 1) {
    const life = random(state, 0.8, 1.3);
    state.bits.push({
      x: state.x + random(state, -8, 8),
      y: state.y - 18 * size,
      vx: random(state, -190, 120),
      vy: random(state, -300, -120),
      size: random(state, 1.6, 3.2),
      angle: random(state, 0, 6),
      spin: random(state, -14, 14),
      life,
      full: 1.3,
      color: index % 4,
    });
  }
}

/** Walks the approval across the button while it is held. */
function rideButton(
  state: RobotState,
  scene: RobotScene,
  held: boolean,
  dt: number,
): void {
  "worklet";
  const { button, size, approved } = scene;
  if (!button) return;
  const start = button.x + 34;
  const end = button.x + button.width - 34;
  if (!state.onButton) {
    if (state.leap) return;
    state.onButton = true;
    state.since = 0;
    leapTo(state, start + 4, button.y + 1, 46, -1);
  }
  if (approved) state.progress = 1;
  else if (held && !state.leap && !state.spent) {
    state.progress += dt / Math.max(0.2, scene.holdDurationMs / 1000);
    if (state.progress >= 1) {
      state.progress = 1;
      state.spent = true;
      state.filled = true;
    }
  } else if (!held || !state.spent) {
    state.progress = Math.max(0, state.progress - dt * 1.5);
  }
  if (state.leap) {
    if (state.cheers === 0) pose(state, -2.5, 2.5);
    return;
  }
  state.y = button.y + 1 + state.dip.value;
  if (approved) {
    state.mood = "happy";
    state.since += dt;
    if (state.cheers === 0) {
      celebrate(state, size);
      state.cheers = 1;
      state.since = 0;
    }
    const cheer = Math.sin(state.time * 12) * 0.25;
    pose(state, -2.6 + cheer, 2.6 - cheer);
    walkTo(state, state.x, 60, dt);
    if (state.since > 0.12 && state.cheers < 3) {
      const back = state.cheers === 1;
      state.cheers += 1;
      state.since = 0;
      leapTo(
        state,
        Math.max(start, state.x - (back ? 26 : 22)),
        button.y + 1,
        back ? 26 : 15,
        back ? -1 : 0,
      );
    } else if (state.cheers >= 3) {
      state.resting += dt;
      swingArms(state, size);
      lookAt(state, 0, 0);
      if (Math.sin(state.time * 1.3) > 0.2)
        state.armGoals[1] = 2.5 + Math.sin(state.time * 13) * 0.35;
    }
    return;
  }
  state.cheers = 0;
  const goal = clamp(button.x + state.progress * button.width, start, end);
  const wanted = clamp((goal - state.x) / dt, -520, 520);
  state.velocity += (wanted - state.velocity) * Math.min(1, dt * 16);
  if (held || state.progress > 0.02) {
    state.mood = held ? "normal" : "worry";
    swingArms(state, size);
    if (held) {
      state.face = 1;
      const effort = clamp(Math.abs(state.velocity) / 60) * 0.8;
      pose(
        state,
        mix(state.armGoals[0], 1.35, effort),
        mix(state.armGoals[1], 1.45, effort),
      );
    }
    lookAt(state, held ? 0.7 : -0.6, 0.1);
  } else {
    state.mood = "normal";
    swingArms(state, size);
    lookAt(state, Math.sin(state.time * 0.8) * 0.5, 0.5);
    if (Math.sin(state.time * 1.1) > 0.55)
      state.armGoals[1] = 2.5 + Math.sin(state.time * 13) * 0.35;
  }
}

function moveBits(state: RobotState, dt: number): void {
  "worklet";
  state.bits = state.bits.filter((bit) => {
    bit.life -= dt;
    bit.vy += (bit.color < 0 ? 40 : 520) * dt;
    bit.x += bit.vx * dt;
    bit.y += bit.vy * dt;
    bit.angle += bit.spin * dt;
    return bit.life > 0;
  });
}

function startReply(state: RobotState): void {
  "worklet";
  state.line = -1;
  state.away = false;
  state.shown = 0;
  state.row = 0;
  state.lit = 0;
  state.onButton = false;
  state.progress = 0;
  state.cheers = 0;
  state.spent = false;
  state.pace = 0;
}

/** Stands in the right place with nothing moving. */
function standStill(
  state: RobotState,
  scene: RobotScene,
  held: boolean,
  dt: number,
): void {
  "worklet";
  const { lines, items, button, track, size } = scene;
  const last = lines[lines.length - 1];
  state.shown = last ? last.start + last.length : 0;
  state.lit = items.length * 2;
  state.row = items.length;
  state.torch = 0;
  state.torchOn = false;
  state.light = 0;
  state.room = 0;
  state.bits = [];
  state.dip = { value: 0, velocity: 0 };
  state.squash = { value: 1, velocity: 0 };
  state.lean = { value: 0, velocity: 0 };
  state.mood = scene.approved ? "happy" : "normal";
  state.onButton = !!button;
  if (button) {
    if (scene.approved) state.progress = 1;
    else if (held && !state.spent) {
      state.progress += dt / Math.max(0.2, scene.holdDurationMs / 1000);
      if (state.progress >= 1) {
        state.progress = 1;
        state.spent = true;
        state.filled = true;
      }
    } else if (!held) state.progress = Math.max(0, state.progress - dt * 1.5);
    place(
      state,
      clamp(
        button.x + state.progress * button.width,
        button.x + 34,
        button.x + button.width - 34,
      ),
      button.y + 1,
      size,
    );
  } else if (last && scene.phase !== "thinking" && scene.phase !== "working")
    place(state, last.x + last.width + 12 * size, last.floor, size);
  else if (track) place(state, track.left + 22 * size, track.floor, size);
  state.arms = [0.3, -0.3];
  state.look = [0, 0];
  state.turn = 1;
}

function robotFrame(
  state: RobotState,
  scene: RobotScene,
  input: RobotInput,
  dt: number,
): void {
  "worklet";
  if (state.phase !== scene.phase) {
    if (scene.phase === "thinking") startReply(state);
    if (scene.phase === "idle") state.visible = false;
    if (scene.phase !== "working") state.torchOn = false;
    state.phase = scene.phase;
    state.since = 0;
    state.resting = 0;
    state.asleep = false;
  }
  if (scene.phase === "idle") return;
  state.time += dt;
  if (!input.held) state.spent = false;
  if (scene.reducedMotion) {
    state.visible = true;
    standStill(state, scene, input.held, dt);
    return;
  }
  const { size, track, lines } = scene;
  if (!state.visible) {
    const floor = track?.floor ?? lines[0]?.floor;
    if (floor === undefined) return;
    state.visible = true;
    place(state, -scene.edge - 14 * size, floor, size);
  }
  if (input.held) {
    state.asleep = false;
    state.resting = 0;
  }
  if (state.asleep) return;
  const gravityX = clamp(input.gravityX, -1, 1);
  state.gravityX += (gravityX - state.gravityX) * (1 - Math.exp(-dt * 12));

  if (scene.phase === "thinking") think(state, scene, dt);
  else if (scene.phase === "working") work(state, scene, dt);
  else {
    // A hold is an instruction: skip the show and get to the button.
    if (input.held && scene.button && !state.onButton) {
      const last = lines[lines.length - 1];
      state.shown = last ? last.start + last.length : state.shown;
      state.row = scene.items.length;
      state.lit = state.row * 2;
      state.torchOn = false;
      state.light = 0;
      if (state.away && last) {
        state.away = false;
        place(state, last.x + last.width + 12 * size, last.floor, size);
      }
      state.leap = undefined;
    }
    const riding = state.onButton && !!scene.button;
    if (riding || (input.held && scene.button))
      rideButton(state, scene, input.held, dt);
    else {
      state.onButton = false;
      if (
        followText(state, scene, dt) &&
        lightList(state, scene, dt) &&
        scene.phase !== "listing"
      ) {
        if (scene.button) rideButton(state, scene, input.held, dt);
        else {
          state.resting += dt;
          swingArms(state, size);
        }
      }
    }
  }
  moveBody(state, size, dt);
  moveBits(state, dt);
  pull(state.dip, 0, 520, 0.33, dt);
  // Tools can run for a while, so waiting steps stay easier to read.
  const night = scene.phase === "working" ? 0.45 : 1;
  const dark = state.torchOn && state.torch > 0.15 ? night : 0;
  state.room += (dark - state.room) * Math.min(1, dt * 6);
  // Nothing left to do: power down instead of draining the battery.
  if (state.resting > 8 && state.bits.length === 0) state.asleep = true;
}

/** Advances the robot by `seconds`. Mutates and returns `state`. */
export function stepRobot(
  state: RobotState,
  scene: RobotScene,
  input: RobotInput,
  seconds: number,
): RobotState {
  "worklet";
  // Small steps keep the springs stable, and as many as the frame needs, so a
  // slow device drops frames instead of running in slow motion.
  let rest = clamp(seconds, 0.001, 0.5);
  while (rest > 0.0001) {
    const dt = Math.min(rest, 0.034);
    robotFrame(state, scene, input, dt);
    rest -= dt;
  }
  return state;
}
