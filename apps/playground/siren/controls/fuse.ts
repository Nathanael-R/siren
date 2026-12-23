/**
 * The point a fuse has burned to, going clockwise around a rounded rectangle
 * from the middle of its top edge.
 */
export function fusePoint(
  progress: number,
  width: number,
  height: number,
  radius: number,
): { x: number; y: number } {
  "worklet";
  const r = Math.min(radius, width / 2, height / 2);
  const top = width / 2 - r;
  const side = height - 2 * r;
  const curve = (Math.PI * r) / 2;
  const total = 4 * top + 2 * side + 4 * curve;
  let left = Math.min(1, Math.max(0, progress)) * total;
  if (left <= top) return { x: width / 2 + left, y: 0 };
  left -= top;
  if (left <= curve)
    return {
      x: width - r + Math.sin(left / r) * r,
      y: r - Math.cos(left / r) * r,
    };
  left -= curve;
  if (left <= side) return { x: width, y: r + left };
  left -= side;
  if (left <= curve)
    return {
      x: width - r + Math.cos(left / r) * r,
      y: height - r + Math.sin(left / r) * r,
    };
  left -= curve;
  if (left <= 2 * top) return { x: width - r - left, y: height };
  left -= 2 * top;
  if (left <= curve)
    return {
      x: r - Math.sin(left / r) * r,
      y: height - r + Math.cos(left / r) * r,
    };
  left -= curve;
  if (left <= side) return { x: 0, y: height - r - left };
  left -= side;
  if (left <= curve)
    return {
      x: r - Math.cos(left / r) * r,
      y: r - Math.sin(left / r) * r,
    };
  left -= curve;
  return { x: r + left, y: 0 };
}
