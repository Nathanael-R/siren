import type { WaveformSamples } from "./recording";

export function normalizeAmplitude(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

export function decibelsToAmplitude(decibels: number, floorDb = -60): number {
  if (!Number.isFinite(decibels)) return 0;
  const floor = Math.min(-1, floorDb);
  return normalizeAmplitude((Math.max(floor, decibels) - floor) / -floor);
}

export function normalizeSamples(samples: WaveformSamples): number[] {
  return samples.map(normalizeAmplitude);
}

export function bucketSamples(
  samples: WaveformSamples,
  bucketCount: number,
): number[] {
  const count = Math.max(0, Math.floor(bucketCount));
  if (count === 0 || samples.length === 0) return [];
  if (samples.length <= count) return normalizeSamples(samples);

  const result = new Array<number>(count);
  const width = samples.length / count;
  for (let bucket = 0; bucket < count; bucket += 1) {
    const start = Math.floor(bucket * width);
    const end = Math.max(start + 1, Math.floor((bucket + 1) * width));
    let peak = 0;
    for (let index = start; index < end && index < samples.length; index += 1) {
      peak = Math.max(peak, normalizeAmplitude(samples[index] ?? 0));
    }
    result[bucket] = peak;
  }
  return result;
}

export function deriveVisibleBucketCount(input: {
  width: number;
  barWidth: number;
  gap: number;
  pixelRatio?: number;
  maximumDensity?: number;
}): number {
  const width = Math.max(0, input.width);
  const itemWidth = Math.max(1, input.barWidth + Math.max(0, input.gap));
  const densityLimit = Math.max(1, input.maximumDensity ?? 240);
  const pixelLimit = Math.floor(width * Math.max(1, input.pixelRatio ?? 1));
  return Math.max(
    1,
    Math.min(
      densityLimit,
      pixelLimit,
      Math.floor((width + input.gap) / itemWidth),
    ),
  );
}

/**
 * Summarizes a recording of any length into at most `capacity` peak buckets.
 * When full, neighbouring buckets merge and each bucket then covers twice as
 * many samples, so memory stays fixed and the whole recording stays visible.
 */
export class WaveformAccumulator {
  readonly capacity: number;
  private buckets: number[] = [];
  private samplesPerBucket = 1;
  private pendingPeak = 0;
  private pendingCount = 0;

  constructor(capacity = 240) {
    if (!Number.isInteger(capacity) || capacity < 2 || capacity % 2 !== 0)
      throw new RangeError("capacity must be a positive even integer");
    this.capacity = capacity;
  }

  push(sample: number): void {
    this.pendingPeak = Math.max(this.pendingPeak, normalizeAmplitude(sample));
    this.pendingCount += 1;
    if (this.pendingCount < this.samplesPerBucket) return;
    this.buckets.push(this.pendingPeak);
    this.pendingPeak = 0;
    this.pendingCount = 0;
    if (this.buckets.length === this.capacity) this.compact();
  }

  clear(): void {
    this.buckets = [];
    this.samplesPerBucket = 1;
    this.pendingPeak = 0;
    this.pendingCount = 0;
  }

  toArray(): number[] {
    return this.pendingCount > 0
      ? [...this.buckets, this.pendingPeak]
      : [...this.buckets];
  }

  private compact(): void {
    const half = this.capacity / 2;
    for (let index = 0; index < half; index += 1)
      this.buckets[index] = Math.max(
        this.buckets[index * 2] ?? 0,
        this.buckets[index * 2 + 1] ?? 0,
      );
    this.buckets.length = half;
    this.samplesPerBucket *= 2;
  }
}
