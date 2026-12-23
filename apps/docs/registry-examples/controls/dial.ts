/** Degrees the dial sweeps, centered at the top. */
export const dialSweep = 270;

export function dialAngle(index: number, count: number): number {
  "worklet";
  return count < 2 ? 0 : -dialSweep / 2 + (index * dialSweep) / (count - 1);
}

export function dialIndex(angle: number, count: number): number {
  "worklet";
  if (count < 2) return 0;
  const at = ((angle + dialSweep / 2) / dialSweep) * (count - 1);
  return Math.min(count - 1, Math.max(0, Math.round(at)));
}

/** Degrees clockwise from the top for a point around the center. */
export function pointerAngle(x: number, y: number): number {
  "worklet";
  return (Math.atan2(x, -y) * 180) / Math.PI;
}

/** The shortest way round from one angle to another. */
export function angleBetween(from: number, to: number): number {
  "worklet";
  let change = to - from;
  if (change > 180) change -= 360;
  if (change < -180) change += 360;
  return change;
}
