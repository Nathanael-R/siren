export type FoldPoint = [number, number];
export type FoldFace = {
  points: [FoldPoint, FoldPoint, FoldPoint];
  /** Which side of the paper shows: 0 or 1. */
  side: 0 | 1;
  /** 1 is fully lit. */
  light: number;
};

function ease(amount: number): number {
  "worklet";
  const at = Math.min(1, Math.max(0, amount));
  return at < 0.5 ? 4 * at * at * at : 1 - Math.pow(2 - 2 * at, 3) / 2;
}

/**
 * A right triangle folded in half is the same triangle, smaller. Zooming in as
 * it folds makes one sheet that folds forever. `progress` counts folds, and
 * the result fits a circle of radius 1.31 with y pointing up.
 */
export function foldFaces(progress: number): FoldFace[] {
  "worklet";
  const whole = Math.floor(progress);
  const part = progress - whole;
  const front = (whole % 2) as 0 | 1;
  const back = (1 - front) as 0 | 1;
  const angle = ease(part / 0.74) * Math.PI;
  const zoom = ease((part - 0.34) / 0.66);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const scale = Math.pow(Math.SQRT2, zoom);
  const turn = zoom * Math.PI * 0.75;
  const turnCos = Math.cos(turn) * scale;
  const turnSin = Math.sin(turn) * scale;
  const view = (x: number, y: number): FoldPoint => {
    const px = x + 0.5 * zoom;
    const py = y - 0.5 * zoom;
    return [px * turnCos - py * turnSin, px * turnSin + py * turnCos - 0.36];
  };
  const left = view(-1, 0);
  const middle = view(0, 0);
  const top = view(0, 1);
  // The free corner swings over, a little larger while it is near the viewer.
  const corner = view(cos * (1 + 0.24 * sin), -0.1 * sin);
  return [
    { points: [left, middle, top], side: front, light: 1 },
    {
      points: [middle, corner, top],
      side: cos > 0 ? front : back,
      light: 1 - 0.22 * sin,
    },
  ];
}
