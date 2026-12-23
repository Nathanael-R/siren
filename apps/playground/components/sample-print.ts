import { Skia, vec } from "@shopify/react-native-skia";

/** Draws a small landscape, so the darkroom needs no network or model. */
export function samplePrint(seed: number): Uint8Array | undefined {
  const width = 640;
  const height = 480;
  const surface = Skia.Surface.Make(width, height);
  if (!surface) return undefined;
  const canvas = surface.getCanvas();
  const [high, low] = [
    ["#3F6FB0", "#FFB26E"],
    ["#47548F", "#F78F9B"],
    ["#2E7F8C", "#FFD59A"],
  ][seed % 3] as [string, string];
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  paint.setShader(
    Skia.Shader.MakeLinearGradient(
      vec(0, 0),
      vec(0, height * 0.6),
      [Skia.Color(high), Skia.Color(low)],
      null,
      0,
    ),
  );
  canvas.drawPaint(paint);
  paint.setShader(null);
  paint.setColor(Skia.Color("#FFF3CC"));
  canvas.drawCircle(180 + ((seed * 137) % 300), 190, 38, paint);
  ["#B9788A", "#7E5F86", "#463F6B", "#1C2340"].forEach((color, layer) => {
    const hill = Skia.PathBuilder.Make().moveTo(0, height);
    for (let x = 0; x <= width; x += 8)
      hill.lineTo(
        x,
        250 +
          layer * 52 +
          Math.sin(x * 0.011 + layer * 2.1 + seed) * 26 +
          Math.sin(x * 0.029 + layer * 1.3 + seed * 2) * 9,
      );
    paint.setColor(Skia.Color(color));
    canvas.drawPath(hill.lineTo(width, height).close().build(), paint);
  });
  surface.flush();
  return surface.makeImageSnapshot().encodeToBytes();
}
