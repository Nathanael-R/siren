import { noiseSource } from "../light/noise";

/**
 * Two tides of light. The person's voice rises from below, the assistant's
 * comes down from above, they meet in the middle while it thinks, and close to
 * a line when the call ends.
 */
export const tideShader = `
uniform float2 size;
uniform float time;
uniform float person;
uniform float assistant;
uniform float thinking;
uniform float closing;
uniform float live;
uniform float muted;
uniform float night;
uniform float3 cool[3];
uniform float3 warm[3];
${noiseSource}
float3 coolAt(float x) {
  return mix(mix(cool[0], cool[1], smoothstep(0.2, 0.6, x)), cool[2], smoothstep(0.62, 0.95, x));
}
float3 warmAt(float x) {
  return mix(mix(warm[0], warm[1], smoothstep(0.22, 0.6, x)), warm[2], smoothstep(0.6, 0.92, x));
}
float tide(float x, float y, float height, float seed) {
  float n = fbm(float2(x * 1.5 + seed, time * 0.21 + seed));
  float m = fbm(float2(x * 3.1 - time * 0.16 + seed, y * 1.6 - time * 0.12));
  float edge = height * (0.42 + 1.05 * n) + 0.02;
  return exp(-pow(max(y, 0.0) / edge, 1.5) * (1.15 - 0.5 * m));
}
half4 main(float2 at) {
  float2 p = float2(at.x / size.x, 1.0 - at.y / size.y);
  float x = p.x * clamp(size.x / size.y, 0.6, 1.8);
  float open = 1.0 - smoothstep(0.0, 0.55, closing);
  float reach = live * (1.0 - thinking * 0.72) * open;
  float a = tide(x, p.y, reach * (0.15 + 0.5 * person), 1.7) * live * open;
  float b = tide(x, 1.0 - p.y, reach * (0.13 + 0.52 * assistant), 9.2) * live * open;
  float fa = fbm(float2(x * 1.2 - time * 0.13, p.y * 2.2 + time * 0.11));
  float fb = fbm(float2(x * 1.2 + time * 0.12 + 4.0, p.y * 2.2 - time * 0.1));
  float3 ca = coolAt(fa);
  float3 cb = warmAt(fb);
  ca = mix(ca, float3(dot(ca, float3(0.34))), muted * 0.85);
  a *= 1.0 - muted * 0.55;

  float middle = 0.5 + 0.055 * sin(x * 3.2 + time * 0.9)
    + 0.1 * (fbm(float2(x * 2.0 - time * 0.3, time * 0.2)) - 0.5);
  float width = 0.075 + 0.06 * fbm(float2(x * 2.2 + time * 0.35, 3.0));
  float band = exp(-pow(abs(p.y - middle) / width, 1.6));
  float run = 0.45 + 0.55 * pow(0.5 + 0.5 * sin(x * 3.4 - time * 1.9 + sin(time * 0.6)), 1.5);
  float c = band * run * thinking * live * open;
  float blend = smoothstep(0.25, 0.75, fbm(float2(x * 1.1 - time * 0.25, time * 0.1)));
  float3 cc = mix(coolAt(fa), warmAt(fb), blend);

  float half_ = 0.5 * (1.0 - smoothstep(0.55, 1.0, closing));
  float thin = mix(0.12, max(0.0045, 0.9 / size.y), smoothstep(0.1, 0.6, closing));
  float line = closing > 0.001
    ? exp(-pow(abs(p.y - 0.5) / thin, 1.4))
      * (1.0 - smoothstep(half_ - 0.12, half_ + 0.02, abs(p.x - 0.5)))
      * smoothstep(0.0, 0.25, closing) * (1.0 - smoothstep(0.86, 1.0, closing))
    : 0.0;
  float alpha = 1.0 - (1.0 - a * 0.92) * (1.0 - b * 0.92) * (1.0 - c * 0.95) * (1.0 - line);
  float3 bright = mix(warmAt(fb), float3(1.0, 0.93, 0.82), night * 0.6);
  float3 color = (ca * a + cb * b + cc * c + bright * line) / max(a + b + c + line, 0.001);
  color *= 1.0 + 0.12 * night;
  alpha *= mix(0.86, 0.8, night);
  /* A little grain hides the steps between such close colors. */
  alpha += (hash(at + fract(time)) - 0.5) / 90.0 * step(0.004, alpha);
  alpha = clamp(alpha, 0.0, 1.0);
  return half4(half3(clamp(color, 0.0, 1.0) * alpha), half(alpha));
}
`;
