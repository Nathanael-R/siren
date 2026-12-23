import { act, renderHook } from "@testing-library/react-native";
import { AppState, type AppStateStatus } from "react-native";
import {
  useExpoVoiceRecorder,
  type UseExpoVoiceRecorderOptions,
} from "../siren/hooks/use-expo-voice-recorder";
import { mockAudio } from "./mock-expo-audio";

jest.mock("expo-audio", () => require("./mock-expo-audio").mockModule);

let emitAppState: (state: AppStateStatus) => void;
beforeEach(() => {
  jest.useFakeTimers();
  mockAudio.reset();
  jest.spyOn(AppState, "addEventListener").mockImplementation((_type, fn) => {
    emitAppState = fn as typeof emitAppState;
    return { remove: jest.fn() } as never;
  });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const setup = (options: UseExpoVoiceRecorderOptions = {}) => {
  const hook = renderHook(
    (props: UseExpoVoiceRecorderOptions) => useExpoVoiceRecorder(props),
    { initialProps: options },
  );
  const api = () => hook.result.current;
  return {
    ...hook,
    api,
    state: () => api().snapshot.state,
    run: (action: () => unknown) =>
      act(async () => {
        await action();
      }),
  };
};
/** Renders once per polling interval, as a device does. */
const wait = async (ms: number) => {
  for (let elapsed = 0; elapsed < ms; elapsed += 100)
    await act(() => jest.advanceTimersByTimeAsync(100));
};

it("delivers one recording with its duration and measured waveform", async () => {
  const onComplete = jest.fn();
  const { api, run, state } = setup({ onComplete });
  await run(() => api().start());
  expect(state()).toBe("recording");
  mockAudio.metering = -30;
  await wait(1_000);
  expect(api().sample).toBeCloseTo(0.5);
  await run(() => api().stop());
  expect(state()).toBe("preview");
  expect(onComplete).toHaveBeenCalledTimes(1);
  const recording = onComplete.mock.calls[0][0];
  expect(recording).toMatchObject({ uri: "file:///1.m4a", durationMs: 1_000 });
  expect(recording.waveform.length).toBeGreaterThan(5);
  expect(recording.waveform).toContain(0.5);
});

it("writes each recording to its own file", async () => {
  const onComplete = jest.fn();
  const { api, run } = setup({ onComplete });
  for (let index = 0; index < 2; index += 1) {
    await run(() => api().start());
    await wait(500);
    await run(() => api().stop());
  }
  const uris = onComplete.mock.calls.map(([recording]) => recording.uri);
  expect(new Set(uris).size).toBe(2);
});

it("returns audio to playback mode when recording ends", async () => {
  const { api, run } = setup();
  await run(() => api().start());
  expect(mockAudio.mode.allowsRecording).toBe(true);
  await wait(500);
  await run(() => api().stop());
  expect(mockAudio.mode.allowsRecording).toBe(false);
});

it.each(["permission", "mode", "prepare"] as const)(
  "never records when released during %s setup",
  async (step) => {
    const onError = jest.fn();
    const { api, run, state } = setup({ onError });
    const release = mockAudio.hold(step);
    await run(() => void api().start());
    await run(() => void api().stop());
    await run(release);
    expect(mockAudio.recorder.record).not.toHaveBeenCalled();
    expect(state()).toBe("error");
    expect(onError.mock.calls[0][0].type).toBe("recording-too-short");
    // The recorder is usable again.
    await run(() => api().reset());
    await run(() => api().start());
    expect(state()).toBe("recording");
  },
);

it("returns silently to idle when cancelled during setup", async () => {
  const onError = jest.fn();
  const { api, run, state } = setup({ onError });
  const release = mockAudio.hold("prepare");
  await run(() => void api().start());
  await run(() => void api().cancel());
  await run(release);
  expect(state()).toBe("idle");
  expect(mockAudio.recorder.isRecording).toBe(false);
  expect(onError).not.toHaveBeenCalled();
});

it("starts again when pressed while a cancelled start winds down", async () => {
  const { api, run, state } = setup();
  const release = mockAudio.hold("prepare");
  await run(() => void api().start());
  await run(() => void api().cancel());
  await run(() => void api().start());
  await run(release);
  expect(state()).toBe("recording");
  expect(mockAudio.recorder.record).toHaveBeenCalledTimes(1);
});

it("applies a lock requested during setup", async () => {
  const { api, run, state } = setup();
  const release = mockAudio.hold("prepare");
  await run(() => void api().start());
  await run(() => api().lock());
  await run(release);
  expect(state()).toBe("locked");
});

it("keeps the native recording across pause and resume", async () => {
  const { api, run, state } = setup();
  await run(() => api().start());
  await run(() => api().lock());
  await wait(400);
  await run(() => api().pause());
  await wait(1_000);
  expect(state()).toBe("paused");
  expect(api().snapshot.interrupted).toBe(false);
  expect(mockAudio.recorder.stop).not.toHaveBeenCalled();
  await run(() => api().resume());
  expect(state()).toBe("locked");
  await wait(300);
  await run(() => api().stop());
  expect(api().snapshot.recording?.durationMs).toBe(700);
});

it("stops automatically at the maximum duration", async () => {
  const onComplete = jest.fn();
  const { api, run, state } = setup({ maximumDurationMs: 1_000, onComplete });
  await run(() => api().start());
  await wait(1_300);
  expect(state()).toBe("preview");
  expect(mockAudio.recorder.isRecording).toBe(false);
  expect(onComplete).toHaveBeenCalledTimes(1);
});

it("keeps recording when limits change", async () => {
  const { api, run, state, rerender } = setup({ maximumDurationMs: 9_000 });
  await run(() => api().start());
  await wait(200);
  rerender({ maximumDurationMs: 600 });
  expect(state()).toBe("recording");
  await wait(800);
  expect(state()).toBe("preview");
});

it("holds a system interruption as paused until the user resumes", async () => {
  const { api, run, state } = setup();
  await run(() => api().start());
  await wait(500);
  mockAudio.recorder.nativePause();
  await wait(200);
  expect(state()).toBe("paused");
  expect(api().snapshot.interrupted).toBe(true);
  // expo-audio resumes paused recorders by itself on return to foreground.
  mockAudio.recorder.nativeResume();
  await wait(200);
  expect(mockAudio.recorder.isRecording).toBe(false);
  await run(() => api().resume());
  expect(state()).toBe("locked");
  expect(mockAudio.recorder.isRecording).toBe(true);
});

it("pauses when the app enters the background", async () => {
  const { api, run, state } = setup();
  await run(() => api().start());
  await run(() => emitAppState("inactive"));
  expect(state()).toBe("recording");
  await run(() => emitAppState("background"));
  expect(state()).toBe("paused");
  expect(mockAudio.recorder.isRecording).toBe(false);
});

it("surfaces a partial file when native recording ends by itself", async () => {
  const onError = jest.fn();
  const { api, run, state } = setup({ onError });
  await run(() => api().start());
  await run(() =>
    mockAudio.emitStatus({ isFinished: true, url: "file:///stale.m4a" }),
  );
  expect(state()).toBe("recording");
  await run(() =>
    mockAudio.emitStatus({ isFinished: true, url: "file:///1.m4a" }),
  );
  expect(state()).toBe("error");
  expect(onError.mock.calls[0][0]).toMatchObject({
    type: "recording-interrupted",
    partialUri: "file:///1.m4a",
  });
});

it("reports each error once and says when Settings is required", async () => {
  mockAudio.permission = { granted: false, canAskAgain: false };
  const onError = jest.fn();
  const { api, run, rerender } = setup({ onError });
  await run(() => api().start());
  rerender({ onError });
  rerender({ onError });
  expect(onError).toHaveBeenCalledTimes(1);
  expect(onError.mock.calls[0][0]).toMatchObject({
    type: "permission-denied",
    canOpenSettings: true,
  });
  await run(() => api().start());
  expect(onError).toHaveBeenCalledTimes(2);
});

it("ignores a cancelled recording that was still being finalized", async () => {
  const onComplete = jest.fn();
  const onError = jest.fn();
  const { api, run, state } = setup({ onComplete, onError });
  await run(() => api().start());
  await wait(500);
  const release = mockAudio.hold("stop");
  await run(() => void api().stop());
  expect(state()).toBe("processing");
  await run(() => void api().cancel());
  await run(release);
  expect(state()).toBe("idle");
  expect(onComplete).not.toHaveBeenCalled();
  expect(onError).not.toHaveBeenCalled();
});

it("turns the microphone off when unmounted", async () => {
  const { api, run, unmount } = setup();
  await run(() => api().start());
  unmount();
  await wait(100);
  expect(mockAudio.recorder.isRecording).toBe(false);
  expect(mockAudio.mode.allowsRecording).toBe(false);
});

it("does not record when unmounted during setup", async () => {
  const { api, run, unmount } = setup();
  const release = mockAudio.hold("prepare");
  await run(() => void api().start());
  unmount();
  await run(release);
  expect(mockAudio.recorder.record).not.toHaveBeenCalled();
});

it("tolerates commands that do not apply to the current state", async () => {
  const onError = jest.fn();
  const { api, run, state } = setup({ onError });
  await run(() => api().stop());
  await run(() => api().cancel());
  await run(() => api().pause());
  await run(() => api().resume());
  await run(() => api().lock());
  await run(() => api().reset());
  expect(state()).toBe("idle");
  await run(() => Promise.all([api().start(), api().start()]));
  expect(mockAudio.recorder.record).toHaveBeenCalledTimes(1);
  expect(onError).not.toHaveBeenCalled();
});
