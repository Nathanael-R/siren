import { describe, expect, it } from "vitest";
import {
  WaveformAccumulator,
  bucketSamples,
  decibelsToAmplitude,
  deriveVisibleBucketCount,
  normalizeAmplitude,
} from "../src/waveform";

describe("waveform utilities", () => {
  it("normalizes unsafe input", () => {
    expect([
      normalizeAmplitude(-1),
      normalizeAmplitude(0.4),
      normalizeAmplitude(4),
      normalizeAmplitude(NaN),
    ]).toEqual([0, 0.4, 1, 0]);
  });

  it("uses peaks while bounding sample density", () => {
    expect(bucketSamples([0, 0.8, 0.2, 1], 2)).toEqual([0.8, 1]);
    expect(
      deriveVisibleBucketCount({
        width: 100,
        barWidth: 2,
        gap: 2,
        maximumDensity: 20,
      }),
    ).toBe(20);
  });

  it("converts metering decibels", () => {
    expect(decibelsToAmplitude(-60)).toBe(0);
    expect(decibelsToAmplitude(0)).toBe(1);
  });

  it("summarizes a recording of any length in fixed memory", () => {
    const accumulator = new WaveformAccumulator(8);
    for (let index = 0; index < 1_000; index += 1)
      accumulator.push(index === 0 || index === 999 ? 1 : 0.2);
    const samples = accumulator.toArray();
    expect(samples.length).toBeLessThanOrEqual(8);
    expect(samples[0]).toBe(1);
    expect(samples.at(-1)).toBe(1);
    expect(samples[1]).toBe(0.2);
    accumulator.clear();
    expect(accumulator.toArray()).toEqual([]);
    accumulator.push(0.5);
    expect(accumulator.toArray()).toEqual([0.5]);
  });
});
