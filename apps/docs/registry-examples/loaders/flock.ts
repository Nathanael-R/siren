/** A flock with one mind. Worklets only, so it runs on the UI thread. */
export type Bird = {
  /** Place in the flock, inside a unit circle. */
  homeX: number;
  homeY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Quicker birds lead and slower ones trail, which shapes the flock. */
  agility: number;
  /** Place along the tick, from 0 to 1, and how far beside it. */
  along: number;
  offsetX: number;
  offsetY: number;
};

export function createFlock(count: number): Bird[] {
  "worklet";
  const birds: Bird[] = [];
  let seed = 48271;
  const random = (low: number, high: number) => {
    seed = (seed * 16807) % 2147483647;
    return low + (seed / 2147483647) * (high - low);
  };
  for (let index = 0; index < count; index += 1) {
    const angle = index * 2.39996;
    const reach = Math.sqrt((index + 0.5) / count);
    const homeX = Math.cos(angle) * reach;
    const homeY = Math.sin(angle) * reach;
    birds.push({
      homeX,
      homeY,
      x: homeX * 0.6,
      y: homeY * 0.35,
      vx: 0,
      vy: 0,
      agility: random(2.2, 5.2),
      along: count > 1 ? index / (count - 1) : 0,
      offsetX: random(-0.032, 0.032),
      offsetY: random(-0.032, 0.032),
    });
  }
  return birds;
}

/** Moves the flock. The space runs from -1 to 1 both ways. */
export function stepFlock(
  birds: Bird[],
  time: number,
  settled: boolean,
  seconds: number,
): void {
  "worklet";
  const dt = Math.min(0.034, Math.max(0.001, seconds));
  const centerX = Math.sin(time * 0.62) * 0.26;
  const centerY = Math.sin(time * 0.97 + 1) * 0.2;
  const turn = time * 0.5 + Math.sin(time * 0.37) * 1.4;
  const wide = 0.56 + 0.2 * Math.sin(time * 0.8);
  const tall = 0.27 + 0.13 * Math.sin(time * 1.13 + 2);
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  for (const bird of birds) {
    let goalX: number;
    let goalY: number;
    let agility = bird.agility;
    if (settled) {
      const corner = 1 / 3;
      const first = bird.along < corner;
      const part = first
        ? bird.along / corner
        : (bird.along - corner) / (1 - corner);
      goalX =
        (first ? -0.42 + part * 0.29 : -0.13 + part * 0.58) + bird.offsetX;
      goalY = (first ? 0.02 + part * 0.29 : 0.31 - part * 0.66) + bird.offsetY;
      agility = 6.5;
    } else {
      const wave = Math.sin(bird.homeX * 3.4 - time * 2.6) * 0.11;
      const spread = 1 + 0.35 * Math.sin(bird.homeY * 4 + time * 1.7);
      const x = bird.homeX * wide * spread;
      const y = bird.homeY * tall + wave * (0.4 + 0.6 * Math.abs(bird.homeX));
      goalX = centerX + x * cos - y * sin;
      goalY = centerY + x * sin + y * cos;
    }
    const pull = agility * agility * 0.55;
    const drag = agility * 1.25;
    bird.vx += ((goalX - bird.x) * pull - bird.vx * drag) * dt;
    bird.vy += ((goalY - bird.y) * pull - bird.vy * drag) * dt;
    bird.x += bird.vx * dt;
    bird.y += bird.vy * dt;
  }
}
