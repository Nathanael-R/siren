/** Light flowing around a ring, which steadies and draws a tick when done. */
export const haloShader = `
uniform float2 size;
uniform float time;
uniform float done;
uniform float radius;
uniform float stroke;
uniform float3 colors[4];
uniform float3 doneColor;

float3 hueAt(float a) {
  a = fract(a) * 4.0;
  if (a < 1.0) return mix(colors[0], colors[1], a);
  if (a < 2.0) return mix(colors[1], colors[2], a - 1.0);
  if (a < 3.0) return mix(colors[2], colors[3], a - 2.0);
  return mix(colors[3], colors[0], a - 3.0);
}
float segment(float2 p, float2 a, float2 b) {
  float2 q = p - a;
  float2 e = b - a;
  return length(q - e * clamp(dot(q, e) / max(dot(e, e), 0.0001), 0.0, 1.0));
}
half4 main(float2 at) {
  float2 p = at - size * 0.5;
  float turn = atan(p.y, p.x) / 6.28318;
  float flow = 0.5 + 0.5 * sin((turn - time * 0.42) * 6.28318
    + 1.1 * sin((turn * 2.0 + time * 0.23) * 6.28318));
  flow = mix(0.1 + 0.9 * pow(flow, 1.6), 1.0, done);
  float wobble = (1.0 - done) * radius * 0.042 * sin((turn * 3.0 + time * 0.31) * 6.28318);
  float away = abs(length(p) - radius - wobble);
  float core = (1.0 - smoothstep(stroke * 0.1, stroke * 0.62, away)) * flow;
  float glow = exp(-away / (stroke * 1.8)) * flow * 0.62;
  float3 color = mix(hueAt(turn + time * 0.09), doneColor, done * 0.8);
  float s = radius * 0.42;
  float2 start = float2(-s, 0.05 * s);
  float2 corner = float2(-0.25 * s, 0.75 * s);
  float drawn = done * 2.0;
  float mark = 99.0;
  if (drawn > 0.0) mark = segment(p, start, mix(start, corner, clamp(drawn, 0.0, 1.0)));
  if (drawn > 1.0) mark = min(mark, segment(p, corner, mix(corner, float2(s, -0.72 * s), drawn - 1.0)));
  float tick = 1.0 - smoothstep(stroke * 0.3, stroke * 0.62, mark);
  float light = max(core + glow, tick);
  float alpha = clamp(light, 0.0, 1.0);
  /* Fades out before the edge of the canvas. */
  alpha *= 1.0 - smoothstep(size.x * 0.42, size.x * 0.5, length(p));
  return half4(half3(clamp(color * (0.85 + 0.15 * core), 0.0, 1.0) * alpha), half(alpha));
}
`;
