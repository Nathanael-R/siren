import type { VoiceNoteRecorderRef } from "@siren-ui/core/recording";
import { act, fireEvent, render } from "@testing-library/react-native";
import { createRef } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { VoiceNoteRecorder } from "../siren/components/voice-note-recorder";
import { mockAudio } from "./mock-expo-audio";

jest.mock("expo-audio", () => require("./mock-expo-audio").mockModule);
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Soft: "soft" },
  NotificationFeedbackType: { Warning: "warning" },
}));

beforeEach(() => {
  jest.useFakeTimers();
  mockAudio.reset();
});
afterEach(() => jest.useRealTimers());

const setup = () => {
  const onComplete = jest.fn();
  const ref = createRef<VoiceNoteRecorderRef>();
  const screen = render(
    <GestureHandlerRootView>
      <VoiceNoteRecorder ref={ref} onComplete={onComplete} reducedMotion />
    </GestureHandlerRootView>,
  );
  const run = (action: () => unknown) =>
    act(async () => {
      await action();
      await jest.advanceTimersByTimeAsync(500);
    });
  return { onComplete, ref, screen, run };
};

it("completes only after confirmation, then is ready again", async () => {
  const { onComplete, ref, screen, run } = setup();
  await run(() => ref.current?.start());
  await run(() => ref.current?.stop());
  expect(screen.getByLabelText("Recording preview")).toBeTruthy();
  expect(onComplete).not.toHaveBeenCalled();

  await run(() => fireEvent.press(screen.getByText("Use recording")));
  expect(onComplete).toHaveBeenCalledTimes(1);
  expect(onComplete.mock.calls[0][0].uri).toBe("file:///1.m4a");
  expect(screen.getByLabelText("Hold to record")).toBeTruthy();
});

it("does not complete a discarded recording", async () => {
  const { onComplete, ref, screen, run } = setup();
  await run(() => ref.current?.start());
  await run(() => ref.current?.stop());
  await run(() => fireEvent.press(screen.getByText("Discard")));
  expect(onComplete).not.toHaveBeenCalled();
  expect(screen.getByLabelText("Hold to record")).toBeTruthy();
});

it("shows an interruption and lets the user finish the partial note", async () => {
  const { ref, screen, run } = setup();
  await run(() => ref.current?.start());
  await run(() => mockAudio.recorder.nativePause());
  expect(screen.getByLabelText("Audio interrupted")).toBeTruthy();
  expect(screen.getByText("Resume")).toBeTruthy();
  await run(() => fireEvent.press(screen.getByText("Finish")));
  expect(screen.getByLabelText("Recording preview")).toBeTruthy();
});
