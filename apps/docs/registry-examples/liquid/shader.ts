import { COLUMN_COUNT, DROP_COUNT } from "./simulation";

/**
 * Melts every drop and surface into one distance field, then lights it like a
 * clear, wet body. SkSL only allows constant array indices, so surfaces are
 * summed over every column, once per pixel.
 */
export const liquidShader = `
uniform shader backdrop;
uniform float4 drops[${DROP_COUNT}];
uniform float radii[${DROP_COUNT}];
uniform float2 columns[${COLUMN_COUNT}];
uniform float4 button;
uniform float4 wave;
uniform float2 pool;
uniform float3 tint;
uniform float3 surface;
uniform float3 ink;
uniform float melt;
uniform float clarity;
uniform float roll;

float2 room(float2 v) {
  float x = sin(roll);
  float y = cos(roll);
  return float2(v.x * y + v.y * x, -v.x * x + v.y * y);
}

float join(float a, float b) {
  float f = max(melt - abs(a - b), 0.0) / melt;
  return min(a, b) - f * f * melt * 0.25;
}

/* Cubic b-spline through the columns: xy is the value, zw its slope. */
float4 surfaceAt(float u) {
  float x = clamp(u, 0.0, 1.0) * ${COLUMN_COUNT - 1}.0;
  float4 sum = float4(0.0);
  float weight = 0.0;
  float bend = 0.0;
  for (int i = 0; i < ${COLUMN_COUNT}; i++) {
    float d = x - float(i);
    float a = abs(d);
    if (a < 2.0) {
      float w = a < 1.0 ? (4.0 - 6.0 * a * a + 3.0 * a * a * a) / 6.0
                        : (2.0 - a) * (2.0 - a) * (2.0 - a) / 6.0;
      float s = a < 1.0 ? (-12.0 * a + 9.0 * a * a) / 6.0
                        : -(2.0 - a) * (2.0 - a) * 0.5;
      s *= d < 0.0 ? -1.0 : 1.0;
      sum.xy += columns[i] * w;
      sum.zw += columns[i] * s;
      weight += w;
      bend += s;
    }
  }
  float2 value = sum.xy / weight;
  return float4(value, (sum.zw - value * bend) / weight * ${COLUMN_COUNT - 1}.0);
}

/* at is the surface under the pixel; nearby points extend it in a line. */
float field(float2 p, float x0, float4 at) {
  float o = 1000.0;
  for (int i = 0; i < ${DROP_COUNT}; i++) {
    if (radii[i] > -20.0) {
      float2 a = drops[i].xy;
      float2 v = drops[i].zw - a;
      float2 z = p - a;
      float g = clamp(dot(z, v) / max(dot(v, v), 0.0001), 0.0, 1.0);
      o = join(o, length(z - v * g) - radii[i]);
    }
  }
  if (wave.w > 0.5) {
    float u = clamp((p.x - wave.x) / wave.y, 0.0, 1.0);
    float u0 = clamp((x0 - wave.x) / wave.y, 0.0, 1.0);
    float2 v = at.xy + at.zw * (u - u0);
    float slope = at.z / wave.y;
    float2 z = float2(p.x - wave.x - u * wave.y, p.y - wave.z - v.x);
    o = join(o, (length(z) - max(1.4, v.y)) / sqrt(1.0 + slope * slope * 0.8));
  }
  if (pool.y > 0.5) {
    float2 z = abs(p - button.xy) - button.zw + button.w;
    float edge = length(max(z, 0.0)) + min(max(z.x, z.y), 0.0) - button.w;
    float slope = at.z / (2.0 * button.z);
    float top = pool.x - at.x - slope * (p.x - x0);
    o = join(o, max(edge, (top - p.y) / sqrt(1.0 + slope * slope)));
  }
  return o;
}

half4 lit(float2 p, float4 at, float o) {
  half4 color = half4(0.0);
  float a = clamp(0.5 - o * 2.0, 0.0, 1.0);
  float clear = smoothstep(0.0, 0.75, clarity);
  float light = dot(surface, float3(0.3, 0.6, 0.1));
  float night = 1.0 - step(0.4, light);

  float2 down = room(float2(1.5, 6.0));
  float2 far = room(float2(2.5, 7.0));
  float shade = mix(0.17, 0.2, clear) * (1.0 - a)
    * (1.0 - smoothstep(-5.0, 7.0, field(p - down, p.x, at)));
  float3 shadeColor = mix(tint * 0.6, float3(0.12, 0.12, 0.14) * light, clear * 0.8);
  if (a <= 0.0) {
    /* Clear liquid focuses light into its own shadow. */
    float focus = clear * 0.5 * (1.0 - smoothstep(-6.0, 1.0, field(p - far, p.x, at)));
    float total = shade + focus * (1.0 - shade);
    float3 glow = mix(float3(1.0), tint, 0.55);
    color = half4(half3(mix(shadeColor * shade, glow * total, focus)), half(total));
  } else {
    float2 n = float2(field(p + float2(0.6, 0.0), p.x, at) - o,
                      field(p + float2(0.0, 0.6), p.x, at) - o);
    n /= max(length(n), 0.0001);
    float2 sun = room(normalize(float2(-0.55, -0.84)));
    float inside = -o;
    float rim = 1.0 - smoothstep(0.0, 7.5, inside);
    float face = dot(n, sun);

    /* Bend the view: hardest at the curved edge, and rippling with the pool. */
    float edge = 1.0 - clamp(inside / 11.0, 0.0, 1.0);
    float2 q = p - n * edge * edge * 13.0;
    float label = 0.0;
    if (pool.y > 0.5) {
      float ripple = at.z * 0.07;
      float deep = exp(-max(p.y - pool.x + at.x, 0.0) / 42.0);
      q -= float2(ripple * 0.62, 0.0) * deep;
      label = backdrop.eval(q).a;
    }

    float depth = 0.35 + 0.65 * smoothstep(0.0, 13.0, inside);
    float absorb = 1.7 * depth * mix(1.0, 0.045, smoothstep(0.35, 1.0, clarity));
    float3 f = mix(tint, surface * pow(max(tint, float3(0.02)), float3(absorb)), clear);
    f += night * clear * tint * mix(0.95, 0.1, smoothstep(0.3, 1.0, clarity))
      * (0.55 + 0.45 * depth);
    f = mix(f, mix(float3(0.067), ink, clear), label);
    f *= mix(0.93, 1.0, smoothstep(0.0, 14.0, inside));
    f = mix(f, f * f * 0.94, max(face, 0.0) * rim * 0.34 * (1.0 - clear));
    float3 low = mix(f * mix(float3(0.55), pow(tint, float3(0.7)) * 0.9, 0.65),
                     f + 0.34 * mix(float3(1.0), tint, 0.4), night);
    float3 high = mix(mix(tint, float3(1.0), 0.52), mix(float3(1.0), tint, 0.12), clear);
    f = mix(f, low, clear * max(face, 0.0) * rim * rim * 0.62);
    f = mix(f, high, max(-face, 0.0) * rim * rim * mix(0.8, mix(0.75, 0.62, night), clear));
    f = mix(f, mix(f * f * 0.9, low, clear),
            mix(0.3, 0.62, clear) * (1.0 - smoothstep(0.0, 1.5, inside)));
    float glint = smoothstep(0.8, 0.97, face) * smoothstep(1.3, 2.2, inside)
      * (1.0 - smoothstep(3.1, 4.3, inside));
    f = clamp(mix(f, float3(1.0), glint * mix(0.88, 0.96, clear)), 0.0, 1.0);
    color = half4(half3(f * a + shadeColor * shade), half(a + shade));
  }
  return color;
}

half4 main(float2 p) {
  float4 at = float4(0.0);
  if (wave.w > 0.5) at = surfaceAt((p.x - wave.x) / wave.y);
  if (pool.y > 0.5) at = surfaceAt((p.x - button.x + button.z) / (2.0 * button.z));
  float o = field(p, p.x, at);
  /* Some Android drivers draw a line where a shader returns early, so leave
     by one exit and reach zero before the edge. */
  half4 color = half4(0.0);
  if (o < 14.0) color = lit(p, at, o) * half(1.0 - smoothstep(11.0, 13.5, o));
  return color;
}
`;
