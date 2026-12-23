import {
  BlendMode,
  BlurStyle,
  PaintStyle,
  Skia,
  StrokeCap,
  TileMode,
  type SkCanvas,
  type SkColor,
  type SkPaint,
  type SkShader,
} from "@shopify/react-native-skia";
import type { RobotState } from "./simulation";

/** Everything the drawing reuses between frames, prepared once per color. */
export type RobotInk = {
  fill: SkPaint;
  stroke: SkPaint;
  layer: SkPaint;
  cut: SkPaint;
  soft: SkPaint;
  body: SkShader;
  head: SkShader;
  colors: {
    tint: SkColor;
    light: SkColor;
    dark: SkColor;
    darker: SkColor;
    limb: SkColor;
    farLimb: SkColor;
    metal: SkColor;
    face: SkColor;
    eyes: SkColor;
    white: SkColor;
    amber: SkColor;
    glow: SkColor;
    beam: SkColor;
    shadow: SkColor;
    dust: SkColor;
    dim: SkColor;
    ready: SkColor;
    confetti: SkColor[];
  };
  night: boolean;
};

function shade(color: SkColor, amount: number): SkColor {
  const result = new Float32Array(4);
  for (let index = 0; index < 3; index += 1) {
    const value = color[index]!;
    result[index] =
      amount < 0 ? value * (1 + amount) : value + (1 - value) * amount;
  }
  result[3] = 1;
  return result;
}

export function createRobotInk(tint: string, background: string): RobotInk {
  const base = Skia.Color(tint);
  const back = Skia.Color(background);
  const night = back[0]! * 0.3 + back[1]! * 0.6 + back[2]! * 0.1 < 0.4;
  const paint = () => {
    const created = Skia.Paint();
    created.setAntiAlias(true);
    return created;
  };
  const stroke = paint();
  stroke.setStyle(PaintStyle.Stroke);
  stroke.setStrokeCap(StrokeCap.Round);
  const cut = paint();
  cut.setBlendMode(BlendMode.DstOut);
  const soft = paint();
  soft.setMaskFilter(Skia.MaskFilter.MakeBlur(BlurStyle.Normal, 10, true));
  const gradient = (top: number, bottom: number, stops: SkColor[]) =>
    Skia.Shader.MakeLinearGradient(
      Skia.Point(-7, top),
      Skia.Point(6, bottom),
      stops,
      [0, 0.48, 1],
      TileMode.Clamp,
    );
  return {
    fill: paint(),
    stroke,
    layer: paint(),
    cut,
    soft,
    body: gradient(-14.4, -5, [shade(base, 0.24), base, shade(base, -0.2)]),
    head: gradient(-6, 6, [shade(base, 0.34), base, shade(base, -0.16)]),
    colors: {
      tint: base,
      light: shade(base, 0.12),
      dark: shade(base, -0.24),
      darker: shade(base, -0.3),
      limb: Skia.Color("#343746"),
      farLimb: Skia.Color("#23252F"),
      metal: Skia.Color("#565A6E"),
      face: Skia.Color("#14161F"),
      eyes: Skia.Color("#C9FFF2"),
      white: Skia.Color("#FFFFFF"),
      amber: Skia.Color("#F3A83A"),
      glow: Skia.Color("#FFD76A"),
      beam: Skia.Color("#FFD65C"),
      shadow: Skia.Color(night ? "#000000" : "#10142A"),
      dust: Skia.Color(night ? "#8A8FA8" : "#9AA0B8"),
      dim: Skia.Color("#0E1126"),
      ready: Skia.Color("#2EC27E"),
      confetti: [
        base,
        Skia.Color("#FFD76A"),
        Skia.Color("#8FB4FF"),
        Skia.Color("#3ECFAE"),
      ],
    },
    night,
  };
}

/** Black or white, whichever reads better on a color. */
export function inkOn(color: string): string {
  const [red = 0, green = 0, blue = 0] = Skia.Color(color);
  return red * 0.3 + green * 0.6 + blue * 0.1 > 0.42 ? "#15161C" : "#FFFFFF";
}

const DEGREES = 180 / Math.PI;

function paintWith(paint: SkPaint, color: SkColor, alpha = 1): SkPaint {
  "worklet";
  paint.setShader(null);
  paint.setColor(color);
  paint.setAlphaf(alpha);
  return paint;
}

function pill(
  canvas: SkCanvas,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
  paint: SkPaint,
): void {
  "worklet";
  canvas.drawRRect(
    Skia.RRectXY(Skia.XYWHRect(x, y, width, height), radius, radius),
    paint,
  );
}

/** Two straight bones with the joint pushed sideways. */
function limb(
  canvas: SkCanvas,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  length: number,
  bend: number,
  paint: SkPaint,
): void {
  "worklet";
  const dx = x1 - x0;
  const dy = y1 - y0;
  const full = Math.hypot(dx, dy) || 1;
  const near = Math.min(full, length * 0.999);
  const out =
    Math.sqrt(Math.max(0, (length * length - near * near) / 4)) * bend;
  const jointX = (x0 + x1) / 2 - (dy / full) * out;
  const jointY = (y0 + y1) / 2 + (dx / full) * out;
  canvas.drawLine(x0, y0, jointX, jointY, paint);
  canvas.drawLine(jointX, jointY, x1, y1, paint);
}

/** Where the arm on one side ends, in robot units. */
function handAt(state: RobotState, side: 0 | 1): { x: number; y: number } {
  "worklet";
  const shoulder = (side ? 1 : -1) * (5.4 - Math.abs(state.turn) * 2.2);
  const angle = state.arms[side];
  return {
    x: shoulder + Math.sin(angle) * 6.4,
    y: -12.6 + Math.cos(angle) * 6.4,
  };
}

function drawBeam(
  canvas: SkCanvas,
  state: RobotState,
  ink: RobotInk,
  size: number,
  dim: { x: number; y: number; width: number; height: number } | null,
): void {
  "worklet";
  const strength = state.torch * state.light;
  const shadowed = dim !== null && state.room > 0.01;
  if (!shadowed && strength < 0.02) return;
  const { colors } = ink;
  if (shadowed) canvas.saveLayer(ink.layer);
  if (shadowed) {
    pill(
      canvas,
      dim.x,
      dim.y,
      dim.width,
      dim.height,
      22,
      paintWith(ink.soft, colors.dim, 0.36 * state.room),
    );
  }
  if (strength >= 0.02) {
    const near = state.turn >= 0 ? 1 : 0;
    const hand = handAt(state, near);
    const cos = Math.cos(state.lean.value);
    const sin = Math.sin(state.lean.value);
    const armY = hand.y + 6.2;
    const x =
      state.x + (hand.x * cos - armY * sin + Math.cos(state.beam) * 6.6) * size;
    const y =
      state.y +
      (-6.2 + hand.x * sin + armY * cos + Math.sin(state.beam) * 6.6) * size;
    const spotX = state.aimX.value;
    const spotY = state.aimY.value;
    const wide = 32;
    const tall = 17;
    // The beam meets the pool of light at its edges, seen from the torch.
    const ux = (x - spotX) / wide;
    const uy = (y - spotY) / tall;
    const away = Math.max(1.02, Math.hypot(ux, uy));
    const middle = Math.atan2(uy, ux);
    const spread = Math.acos(1 / away);
    const across = Math.atan2(spotY - y, spotX - x) + Math.PI / 2;
    const lensX = Math.cos(across) * 1.4 * size;
    const lensY = Math.sin(across) * 1.4 * size;
    const ax = spotX + Math.cos(middle + spread) * wide;
    const ay = spotY + Math.sin(middle + spread) * tall;
    const bx = spotX + Math.cos(middle - spread) * wide;
    const by = spotY + Math.sin(middle - spread) * tall;
    const side = (ax - spotX) * lensX + (ay - spotY) * lensY >= 0 ? 1 : -1;
    const cone = Skia.PathBuilder.Make()
      .moveTo(x + lensX * side, y + lensY * side)
      .lineTo(ax, ay)
      .lineTo(bx, by)
      .lineTo(x - lensX * side, y - lensY * side)
      .close()
      .build();
    const cast = (paint: SkPaint, color: SkColor, alpha: number) => {
      const clear = (amount: number) =>
        Float32Array.of(color[0]!, color[1]!, color[2]!, amount);
      paint.setColor(color);
      paint.setAlphaf(1);
      paint.setShader(
        Skia.Shader.MakeLinearGradient(
          Skia.Point(x, y),
          Skia.Point(spotX, spotY),
          [clear(alpha * 0.95), clear(alpha * 0.4), clear(0)],
          [0, 0.86, 1],
          TileMode.Clamp,
        ),
      );
      canvas.drawPath(cone, paint);
      canvas.save();
      canvas.translate(spotX, spotY);
      canvas.scale(wide, tall);
      paint.setShader(
        Skia.Shader.MakeRadialGradient(
          Skia.Point(0, 0),
          1.18,
          [clear(alpha), clear(alpha * 0.92), clear(0)],
          [0, 0.72, 1],
          TileMode.Clamp,
        ),
      );
      canvas.drawCircle(0, 0, 1.18, paint);
      canvas.restore();
      paint.setShader(null);
    };
    if (shadowed) cast(ink.cut, colors.white, 0.96 * strength);
    cast(ink.fill, colors.beam, (ink.night ? 0.2 : 0.3) * strength);
    for (let index = 0; index < 7; index += 1) {
      const along = (state.time * 0.09 + index * 0.143) % 1;
      const sway =
        Math.sin(state.time * 1.3 + index * 2.1) * tall * along * 0.7;
      canvas.drawCircle(
        x + (spotX - x) * along + Math.cos(across) * sway,
        y + (spotY - y) * along + Math.sin(across) * sway,
        0.55 + 0.5 * along,
        paintWith(ink.fill, colors.white, 0.75 * strength),
      );
    }
  }
  if (shadowed) canvas.restore();
}

function drawArm(
  canvas: SkCanvas,
  state: RobotState,
  ink: RobotInk,
  side: 0 | 1,
  front: boolean,
): void {
  "worklet";
  const { colors } = ink;
  const shoulder = (side ? 1 : -1) * (5.4 - Math.abs(state.turn) * 2.2);
  const hand = handAt(state, side);
  const paint = paintWith(ink.stroke, front ? colors.limb : colors.farLimb);
  paint.setStrokeWidth(2.1);
  limb(canvas, shoulder, -12.6, hand.x, hand.y, 7.4, side ? -1 : 1, paint);
  canvas.drawCircle(
    hand.x,
    hand.y,
    1.75,
    paintWith(ink.fill, front ? colors.light : colors.darker),
  );
}

function drawLeg(
  canvas: SkCanvas,
  state: RobotState,
  ink: RobotInk,
  side: 0 | 1,
  hip: number,
  size: number,
  far: boolean,
): void {
  "worklet";
  const { colors } = ink;
  const foot = state.feet[side];
  const flying = state.leap !== undefined && state.leap.elapsed > 0;
  const x = flying
    ? side
      ? 3.2
      : -3.2
    : Math.min(6, Math.max(-6, (foot.x - state.x) / size));
  const y = flying ? (far ? -3.2 : -1.6) : -foot.lift / size - 1.2;
  const color = far ? colors.farLimb : colors.limb;
  const paint = paintWith(ink.stroke, color);
  paint.setStrokeWidth(2.4);
  const from = (side ? 1 : -1) * (2.5 - Math.abs(state.turn) * 0.6);
  limb(canvas, from, hip, x, y, 6.8, state.turn >= 0 ? 1 : -1, paint);
  pill(
    canvas,
    x - 2.6 + state.turn * 0.9,
    y - 0.8,
    5.2,
    2.4,
    1.2,
    paintWith(ink.fill, color),
  );
}

function drawHead(
  canvas: SkCanvas,
  state: RobotState,
  ink: RobotInk,
  squash: number,
): void {
  "worklet";
  const { colors, fill, stroke } = ink;
  const { turn } = state;
  canvas.save();
  canvas.translate(
    state.headX.value + turn * 0.7,
    state.headY.value - 19.4 * squash + (1 - squash) * 3,
  );
  canvas.rotate(
    (-state.lean.value * 0.55 + state.headX.value * 0.05) * DEGREES,
    0,
    0,
  );
  const tipX = Math.sin(state.antenna.value) * 5.6;
  const tipY = -6.2 - Math.cos(state.antenna.value) * 5.2;
  paintWith(stroke, colors.limb).setStrokeWidth(1.25);
  canvas.drawLine(0, -5.4, tipX * 0.3, -8.6, stroke);
  canvas.drawLine(tipX * 0.3, -8.6, tipX, tipY, stroke);
  const glow =
    state.phase === "thinking" || state.phase === "working"
      ? 0.5 + 0.5 * Math.sin(state.time * 7)
      : state.torch > 0.5
        ? 1
        : 0.35;
  canvas.drawCircle(tipX, tipY, 3.6, paintWith(fill, colors.glow, 0.32 * glow));
  canvas.drawCircle(
    tipX,
    tipY,
    1.65,
    paintWith(fill, glow > 0.5 ? colors.glow : colors.amber),
  );
  pill(
    canvas,
    -9.2 + turn * 0.6,
    -2.2,
    18.4,
    4.4,
    1.6,
    paintWith(fill, colors.dark),
  );
  paintWith(fill, colors.tint).setShader(ink.head);
  pill(canvas, -8.1, -6, 16.2, 12, 4.4, fill);
  pill(canvas, -5.8, -5.1, 7.4, 1.2, 0.6, paintWith(fill, colors.white, 0.34));
  const faceX = turn * 1.5;
  pill(
    canvas,
    -6.3 + faceX,
    -3.5,
    12.6,
    7.6,
    3.1,
    paintWith(fill, colors.face),
  );
  pill(
    canvas,
    -5.4 + faceX,
    -3,
    5,
    1.6,
    0.8,
    paintWith(fill, colors.white, 0.1),
  );
  const eyeX = faceX + turn * 0.9 + state.look[0] * 1.3;
  const eyeY = 0.35 + state.look[1] * 1.1;
  const shut = state.asleep || state.blink < 0.13;
  paintWith(fill, colors.eyes);
  for (let side = -1; side <= 1; side += 2) {
    const x = eyeX + side * 2.55;
    if (shut) pill(canvas, x - 1.1, eyeY - 0.35, 2.2, 0.8, 0.4, fill);
    else if (state.mood === "happy") {
      paintWith(stroke, colors.eyes).setStrokeWidth(1.25);
      canvas.drawLine(x - 1.2, eyeY + 0.7, x, eyeY - 0.6, stroke);
      canvas.drawLine(x, eyeY - 0.6, x + 1.2, eyeY + 0.7, stroke);
    } else if (state.mood === "worry") {
      canvas.save();
      canvas.rotate(side * 16, x, eyeY);
      pill(canvas, x - 0.95, eyeY - 1, 1.9, 2.4, 0.95, fill);
      canvas.restore();
    } else {
      const height = state.mood === "focus" ? 2.1 : 3.3;
      const width =
        1.96 * (side === Math.sign(-turn) ? 1 - Math.abs(turn) * 0.16 : 1);
      pill(canvas, x - width / 2, eyeY - height / 2, width, height, 0.98, fill);
    }
  }
  canvas.restore();
}

/** Draws one frame. Feet stand at 0 and the robot is about 30 units tall. */
export function drawRobot(
  canvas: SkCanvas,
  state: RobotState,
  ink: RobotInk,
  size: number,
  /** Area to darken while the torch is on, or null to leave the lights on. */
  dim: { x: number; y: number; width: number; height: number } | null,
): void {
  "worklet";
  if (!state.visible) return;
  const { colors, fill, stroke } = ink;
  drawBeam(canvas, state, ink, size, dim);

  const { leap, turn } = state;
  const grounded = leap === undefined || leap.elapsed < 0;
  if (grounded)
    canvas.drawOval(
      Skia.XYWHRect(
        state.x - 8.5 * size,
        state.y + 0.6 - 1.7 * size,
        17 * size,
        3.4 * size,
      ),
      paintWith(fill, colors.shadow, ink.night ? 0.45 : 0.17),
    );
  canvas.save();
  canvas.translate(state.x, state.y);
  canvas.scale(size, size);
  if (state.spin !== 0) canvas.rotate(state.spin * DEGREES, 0, -13);
  const squash = Math.min(1.35, Math.max(0.55, state.squash.value));
  const lift = ((state.feet[0].lift + state.feet[1].lift) * 0.18) / size;
  const hip = -6.2 * squash - lift;
  const near = turn >= 0 ? 1 : 0;
  const far = near ? 0 : 1;

  drawLeg(canvas, state, ink, far, hip, size, true);
  canvas.save();
  canvas.rotate(state.lean.value * DEGREES, 0, hip);
  drawArm(canvas, state, ink, far, false);
  const width = 1 / Math.sqrt(squash);
  const top = -14.4 * squash;
  paintWith(fill, colors.tint).setShader(ink.body);
  pill(canvas, -5.8 * width, top, 11.6 * width, hip + 1.4 - top, 3.6, fill);
  pill(
    canvas,
    -2.5 + turn * 1.8,
    top + 3.1,
    5,
    2.6,
    1.3,
    paintWith(fill, colors.white, 0.9),
  );
  const busy = state.phase === "thinking" || state.phase === "working";
  canvas.drawCircle(
    -1.1 + turn * 1.8,
    top + 4.4,
    0.75,
    paintWith(
      fill,
      busy ? colors.tint : colors.ready,
      busy ? 0.6 + 0.4 * Math.sin(state.time * 9) : 1,
    ),
  );
  drawHead(canvas, state, ink, squash);
  canvas.restore();

  drawLeg(canvas, state, ink, near, hip, size, false);
  canvas.save();
  canvas.rotate(state.lean.value * DEGREES, 0, hip);
  drawArm(canvas, state, ink, near, true);
  if (state.torch > 0.02) {
    const hand = handAt(state, near);
    canvas.translate(hand.x, hand.y);
    canvas.rotate((state.beam - state.lean.value) * DEGREES, 0, 0);
    canvas.scale(state.torch, state.torch);
    pill(canvas, -1.5, -1.35, 6, 2.7, 1, paintWith(fill, colors.limb));
    pill(canvas, 3.6, -2.1, 2.6, 4.2, 0.8, paintWith(fill, colors.metal));
    pill(canvas, 5.9, -1.8, 1, 3.6, 0.5, paintWith(fill, colors.glow));
  }
  canvas.restore();
  canvas.restore();

  for (const bit of state.bits) {
    const left = Math.min(1, Math.max(0, bit.life / bit.full));
    if (bit.color < 0) {
      canvas.drawCircle(
        bit.x,
        bit.y,
        bit.size * (1.6 - left * 0.6),
        paintWith(fill, colors.dust, left * 0.4),
      );
      continue;
    }
    canvas.save();
    canvas.translate(bit.x, bit.y);
    canvas.rotate(bit.angle * DEGREES, 0, 0);
    canvas.drawRect(
      Skia.XYWHRect(-bit.size, -bit.size / 2, bit.size * 2, bit.size),
      paintWith(fill, colors.confetti[bit.color]!, Math.min(1, left * 2)),
    );
    canvas.restore();
  }
  paintWith(stroke, colors.limb);
}
