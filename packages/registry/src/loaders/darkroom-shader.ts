import { noiseSource } from "../light/noise";

/** Brings an image up from blank paper, darkest parts first, like a print. */
export const darkroomShader = `
uniform shader image;
uniform float2 size;
uniform float time;
uniform float progress;
uniform float ready;
uniform float2 touch;
uniform float ripple;
uniform float3 paper;
${noiseSource}
half4 main(float2 at) {
  float2 unit = at / min(size.x, size.y);
  float2 from = (at - touch) / min(size.x, size.y);
  float away = length(from);
  float2 push = normalize(from + 0.0001) * sin(away * 26.0 - time * 9.0)
    * exp(-away * 2.6) * ripple * 0.02;
  float2 p = clamp(at + push * min(size.x, size.y), float2(0.5), size - 0.5);
  float3 picture = image.eval(p).rgb;
  float light = dot(picture, float3(0.3, 0.6, 0.1));
  float order = fbm(unit * 4.0 + 3.7) * 0.55 + light * 0.45;
  float seen = smoothstep(order - 0.16, order + 0.16, progress * 1.32 - 0.08) * ready;
  float3 sepia = mix(paper * float3(0.2, 0.11, 0.09), paper, light * 1.05);
  float3 print = mix(sepia, picture, smoothstep(0.45, 1.0, progress));
  float3 blank = paper * (0.96 + 0.05 * noise(at * 0.9));
  float3 color = mix(blank, print, seen);
  float wet = 1.0 - smoothstep(0.86, 1.0, progress);
  float sheen = 0.5 + 0.5 * sin(unit.x * 9.0 + time * 0.6 + 3.0 * fbm(unit * 3.0 + time * 0.12)
    + dot(push, float2(400.0)));
  color += wet * 0.06 * pow(sheen, 6.0);
  /* Exactly the original once finished. */
  color = mix(color, image.eval(at).rgb, smoothstep(0.96, 1.0, progress) * ready);
  return half4(half3(clamp(color, 0.0, 1.0)), 1.0);
}
`;
