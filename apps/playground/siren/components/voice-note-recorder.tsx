import type {
  SirenRecording,
  VoiceNoteRecorderRef,
} from "@siren-ui/core/recording";
import { forwardRef, useImperativeHandle } from "react";
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
  ReduceMotion,
} from "react-native-reanimated";
import { useExpoVoiceRecorder } from "../hooks/use-expo-voice-recorder";
import { AudioStatusIndicator } from "./audio-status-indicator";
import { HoldToRecord } from "./hold-to-record";
import { LiveWaveform } from "./live-waveform";
import { MotionPressable } from "./motion-pressable";
import { RecordingPreview } from "./recording-preview";
import { RecordingTimer } from "./recording-timer";

export type VoiceNoteRecorderProps = {
  minimumDurationMs?: number;
  maximumDurationMs?: number;
  warningThresholdMs?: number;
  requestPermissionOnStart?: boolean;
  /** Called once, when the user confirms the preview with "Use recording". */
  onComplete: (recording: SirenRecording) => void;
  onError?: (error: unknown) => void;
  labels?: Partial<Record<"cancel" | "lock" | "retry" | "record", string>>;
  reducedMotion?: boolean;
  style?: StyleProp<ViewStyle>;
};

export const VoiceNoteRecorder = forwardRef<
  VoiceNoteRecorderRef,
  VoiceNoteRecorderProps
>(function VoiceNoteRecorder(
  {
    minimumDurationMs,
    maximumDurationMs,
    warningThresholdMs,
    requestPermissionOnStart = false,
    onComplete,
    onError,
    labels,
    reducedMotion,
    style,
  },
  ref,
) {
  const recorder = useExpoVoiceRecorder({
    minimumDurationMs,
    maximumDurationMs,
    requestPermissionOnStart,
    onError,
  });
  const { snapshot } = recorder;
  const enter = reducedMotion ? undefined : recorderEnter;
  const exit = reducedMotion ? undefined : recorderExit;
  const layout = reducedMotion ? undefined : recorderLayout;
  useImperativeHandle(
    ref,
    () => ({
      start: recorder.start,
      stop: recorder.stop,
      cancel: recorder.cancel,
      pause: recorder.pause,
      resume: recorder.resume,
    }),
    [recorder],
  );
  if (snapshot.state === "preview" && snapshot.recording) {
    return (
      <View style={style}>
        <Animated.View entering={enter} exiting={exit} layout={layout}>
          <RecordingPreview
            recording={snapshot.recording}
            onDiscard={recorder.reset}
            onConfirm={(recording) => {
              recorder.reset();
              onComplete(recording);
            }}
            reducedMotion={reducedMotion}
          />
        </Animated.View>
      </View>
    );
  }
  if (snapshot.state === "error") {
    return (
      <Animated.View
        entering={enter}
        exiting={exit}
        layout={layout}
        style={[styles.root, style]}
      >
        <AudioStatusIndicator
          status="error"
          label={snapshot.error?.type.replaceAll("-", " ")}
          reducedMotion={reducedMotion}
        />
        {snapshot.error?.type === "recording-interrupted" &&
        snapshot.error.partialUri ? (
          <Text selectable style={styles.message}>
            A partial recording is available at {snapshot.error.partialUri}
          </Text>
        ) : null}
        <MotionPressable
          onPress={recorder.reset}
          style={styles.action}
          reducedMotion={reducedMotion}
        >
          <Text>{labels?.retry ?? "Try again"}</Text>
        </MotionPressable>
      </Animated.View>
    );
  }
  const active =
    snapshot.state === "recording" ||
    snapshot.state === "locked" ||
    snapshot.state === "paused";
  return (
    <Animated.View
      accessibilityLabel="Voice note recorder"
      entering={enter}
      exiting={exit}
      layout={layout}
      style={[styles.root, style]}
    >
      <AudioStatusIndicator
        status={
          snapshot.state === "processing"
            ? "loading"
            : snapshot.state === "paused"
              ? snapshot.interrupted
                ? "interrupted"
                : "paused"
              : active
                ? "recording"
                : "ready"
        }
        reducedMotion={reducedMotion}
      />
      {active ? (
        <Animated.View
          entering={enter}
          exiting={exit}
          layout={layout}
          style={styles.activeContent}
        >
          <LiveWaveform
            sample={recorder.sample}
            paused={snapshot.state === "paused"}
            reducedMotion={reducedMotion}
          />
          <RecordingTimer
            durationMs={snapshot.durationMs}
            state={snapshot.state === "paused" ? "paused" : "recording"}
            warningThresholdMs={warningThresholdMs}
            maximumDurationMs={maximumDurationMs}
          />
        </Animated.View>
      ) : null}
      <HoldToRecord
        active={active}
        locked={snapshot.state === "locked" || snapshot.state === "paused"}
        disabled={snapshot.state === "processing"}
        onStart={recorder.start}
        onCancel={recorder.cancel}
        onLock={recorder.lock}
        onRelease={recorder.stop}
        label={labels?.record}
        cancelLabel={labels?.cancel}
        lockLabel={labels?.lock}
        reducedMotion={reducedMotion}
      />
      {snapshot.state === "locked" || snapshot.state === "paused" ? (
        <Animated.View
          entering={enter}
          exiting={exit}
          layout={layout}
          style={styles.row}
        >
          <MotionPressable
            onPress={() =>
              void (snapshot.state === "paused"
                ? recorder.resume()
                : recorder.pause())
            }
            style={styles.action}
            reducedMotion={reducedMotion}
          >
            <Text>{snapshot.state === "paused" ? "Resume" : "Pause"}</Text>
          </MotionPressable>
          <MotionPressable
            onPress={() => void recorder.stop()}
            style={styles.action}
            reducedMotion={reducedMotion}
          >
            <Text>Finish</Text>
          </MotionPressable>
        </Animated.View>
      ) : null}
    </Animated.View>
  );
});

const recorderEnter = FadeIn.duration(180).reduceMotion(ReduceMotion.System);
const recorderExit = FadeOut.duration(140).reduceMotion(ReduceMotion.System);
const recorderLayout = LinearTransition.duration(200).reduceMotion(
  ReduceMotion.System,
);

const styles = StyleSheet.create({
  root: { padding: 16, gap: 14, borderRadius: 20, backgroundColor: "#F8F9FA" },
  activeContent: { gap: 14 },
  row: { flexDirection: "row", gap: 8 },
  action: {
    minHeight: 44,
    paddingHorizontal: 16,
    justifyContent: "center",
    alignSelf: "flex-start",
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#8B929E",
  },
  message: { color: "#5D6470" },
});
