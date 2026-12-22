import { describe, expect, it, vi } from "vitest";
import { RecorderController } from "../src/recorder-controller";

describe("RecorderController", () => {
  it("enforces transitions and preserves millisecond timing", () => {
    let now = 1000;
    const controller = new RecorderController({
      minimumDurationMs: 200,
      now: () => now,
    });
    controller.start();
    now = 1250;
    controller.pause();
    now = 1400;
    controller.resume();
    now = 1650;
    controller.process();
    const recording = controller.complete({ uri: "file://voice.m4a" });
    expect(recording?.durationMs).toBe(500);
    expect(controller.getSnapshot().state).toBe("preview");
  });

  it("returns a typed short-recording error", () => {
    const controller = new RecorderController({ minimumDurationMs: 300 });
    controller.start();
    controller.process();
    expect(
      controller.complete({ uri: "file://short.m4a", durationMs: 20 }),
    ).toBeUndefined();
    expect(controller.getSnapshot().error?.type).toBe("recording-too-short");
  });

  it("fires the maximum callback once", () => {
    let now = 0;
    const onMaximum = vi.fn();
    const controller = new RecorderController({
      maximumDurationMs: 100,
      now: () => now,
      onMaximumDuration: onMaximum,
    });
    controller.start();
    now = 120;
    controller.tick();
    controller.tick();
    expect(onMaximum).toHaveBeenCalledTimes(1);
  });

  it("returns to the locked state after a locked recording is paused", () => {
    const controller = new RecorderController();
    controller.start();
    controller.lock();
    controller.pause();
    expect(controller.getSnapshot()).toMatchObject({
      state: "paused",
      interrupted: false,
    });
    controller.resume();
    expect(controller.getSnapshot().state).toBe("locked");
    controller.cancel();
    controller.start();
    controller.pause();
    controller.resume();
    expect(controller.getSnapshot().state).toBe("recording");
  });

  it("suspends without losing time and resumes hands-free", () => {
    let now = 0;
    const controller = new RecorderController({ now: () => now });
    controller.start();
    now = 400;
    controller.suspend();
    now = 5_000;
    expect(controller.getSnapshot()).toMatchObject({
      state: "paused",
      interrupted: true,
      durationMs: 400,
    });
    controller.resume();
    expect(controller.getSnapshot()).toMatchObject({
      state: "locked",
      interrupted: false,
    });
    now = 5_100;
    expect(controller.tick()).toBe(500);
  });

  it("applies changed limits to an active recording", () => {
    let now = 0;
    const onMaximum = vi.fn();
    const controller = new RecorderController({
      now: () => now,
      onMaximumDuration: onMaximum,
    });
    controller.start();
    controller.setLimits({ maximumDurationMs: 200 });
    now = 250;
    controller.tick();
    expect(onMaximum).toHaveBeenCalledTimes(1);
    expect(controller.getSnapshot().state).toBe("recording");
  });
});
