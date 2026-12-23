import {
  RecorderController,
  type RecorderSnapshot,
} from "@siren-ui/core/recorder-controller";
import type {
  SirenRecorderError,
  SirenRecording,
} from "@siren-ui/core/recording";
import {
  WaveformAccumulator,
  decibelsToAmplitude,
} from "@siren-ui/core/waveform";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { AppState } from "react-native";
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
  type RecordingOptions,
  type RecordingStatus,
} from "expo-audio";

export type UseExpoVoiceRecorderOptions = {
  minimumDurationMs?: number;
  maximumDurationMs?: number;
  requestPermissionOnStart?: boolean;
  /** Called once when recording stops with a usable file. */
  onComplete?: (recording: SirenRecording) => void;
  /** Called once per error. */
  onError?: (error: SirenRecorderError) => void;
};

const recordingOptions: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  isMeteringEnabled: true,
};
const recordingAudioMode = {
  allowsRecording: true,
  playsInSilentMode: true,
  interruptionMode: "doNotMix",
} as const;
const playbackAudioMode = { ...recordingAudioMode, allowsRecording: false };

/** One press of record, from the first permission check to native cleanup. */
type Session = {
  live: boolean;
  /** Why the session must not continue. A cancel overrides a stop. */
  ending?: "stop" | "cancel";
  lockRequested: boolean;
  prepared: boolean;
  audioModeAcquired: boolean;
  closed: Promise<void>;
  close: () => void;
};

function createSession(): Session {
  let close = () => {};
  const closed = new Promise<void>((resolve) => {
    close = resolve;
  });
  return {
    live: false,
    lockRequested: false,
    prepared: false,
    audioModeAcquired: false,
    closed,
    close,
  };
}

export function useExpoVoiceRecorder(
  options: UseExpoVoiceRecorderOptions = {},
) {
  const { minimumDurationMs, maximumDurationMs } = options;
  const optionsRef = useRef(options);
  const sessionRef = useRef<Session | undefined>(undefined);
  const statusListenerRef = useRef<(status: RecordingStatus) => void>(() => {});
  const maximumListenerRef = useRef<() => void>(() => {});
  const mountedRef = useRef(false);
  const reportedErrorRef = useRef<SirenRecorderError | undefined>(undefined);

  // expo-audio keeps the first listener it receives, so route through a ref.
  const recorder = useAudioRecorder(recordingOptions, (status) =>
    statusListenerRef.current(status),
  );
  const recorderState = useAudioRecorderState(recorder, 100);
  const [waveform] = useState(() => new WaveformAccumulator());
  const [controller] = useState(
    () =>
      new RecorderController({
        minimumDurationMs,
        maximumDurationMs,
        onMaximumDuration: () => maximumListenerRef.current(),
      }),
  );
  const snapshot = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getSnapshot,
  );

  /** Stops native capture and returns the audio session to playback. */
  const closeSession = useCallback(
    async (session: Session) => {
      if (session.prepared) {
        try {
          await recorder.stop();
        } catch {
          // Nothing was recording, or the native recorder is already released.
        }
      }
      if (session.audioModeAcquired) {
        try {
          await setAudioModeAsync(playbackAudioMode);
        } catch {
          // A failed mode change must not hide the recording result.
        }
      }
      if (sessionRef.current === session) sessionRef.current = undefined;
      session.close();
    },
    [recorder],
  );

  const isCapturing = useCallback(() => {
    const { state } = controller.getSnapshot();
    return state === "recording" || state === "locked";
  }, [controller]);

  /** Ends a live session that native code can no longer continue. */
  const interrupt = useCallback(
    (partialUri?: string, cause?: unknown) => {
      const session = sessionRef.current;
      if (!session?.live || session.ending) return;
      session.ending = "stop";
      controller.interrupt(partialUri, cause);
      void closeSession(session);
    },
    [closeSession, controller],
  );

  /** Mirrors a system pause without ever restarting the microphone itself. */
  const suspend = useCallback(() => {
    if (!sessionRef.current?.live || !isCapturing()) return;
    try {
      if (recorder.getStatus().isRecording) recorder.pause();
      controller.suspend();
    } catch (cause) {
      interrupt(recorder.uri ?? undefined, cause);
    }
  }, [controller, interrupt, isCapturing, recorder]);

  const start = useCallback(async () => {
    const previous = sessionRef.current;
    if (previous && !previous.ending) return;
    const session = createSession();
    sessionRef.current = session;
    await previous?.closed;

    const isCurrent = () =>
      mountedRef.current && sessionRef.current === session;
    // The user may release, cancel, or leave while native setup is pending.
    const abandon = async () => {
      if (!session.ending && isCurrent()) return false;
      const current = isCurrent();
      await closeSession(session);
      if (!current || !mountedRef.current || sessionRef.current) return true;
      if (
        session.ending === "stop" &&
        controller.getSnapshot().state !== "requesting-permission"
      )
        controller.rejectTooShort(0);
      else controller.reset();
      return true;
    };

    try {
      if (await abandon()) return;
      controller.reset();
      let permission = await AudioModule.getRecordingPermissionsAsync();
      if (await abandon()) return;
      if (!permission.granted) {
        controller.requestPermission();
        if (optionsRef.current.requestPermissionOnStart) {
          permission = await AudioModule.requestRecordingPermissionsAsync();
          if (await abandon()) return;
        }
        if (!permission.granted) {
          // Settings is the only way forward once the system stops asking.
          controller.permissionResolved(false, !permission.canAskAgain);
          await closeSession(session);
          return;
        }
      }
      session.audioModeAcquired = true;
      await setAudioModeAsync(recordingAudioMode);
      if (await abandon()) return;
      session.prepared = true;
      // Passing options creates a new file. Without them iOS reuses the last
      // one and overwrites a recording the application already owns.
      await recorder.prepareToRecordAsync(recordingOptions);
      if (await abandon()) return;
      waveform.clear();
      recorder.record();
      session.live = true;
      controller.start();
      if (session.lockRequested) controller.lock();
    } catch (cause) {
      const report = isCurrent() && !session.ending;
      session.ending ??= "stop";
      if (report) controller.unavailable(cause);
      await closeSession(session);
    }
  }, [closeSession, controller, recorder, waveform]);

  const stop = useCallback(async () => {
    const session = sessionRef.current;
    if (!session || session.ending) return;
    session.ending = "stop";
    if (!session.live) {
      // Setup is still pending; start() sees the request and winds down.
      await session.closed;
      return;
    }

    // Read native time before stopping, because stopping resets it.
    const nativeDurationMs = recorder.getStatus().durationMillis;
    controller.process();
    let failure: { cause: unknown } | undefined;
    try {
      await recorder.stop();
      session.prepared = false;
    } catch (cause) {
      failure = { cause };
    }
    const uri = recorder.uri ?? undefined;
    await closeSession(session);
    // Cancelled or unmounted while the file was being finalized.
    if (!mountedRef.current || controller.getSnapshot().state !== "processing")
      return;
    if (failure || !uri) {
      controller.interrupt(
        uri,
        failure?.cause ??
          new Error("expo-audio did not return a recording URI"),
      );
      return;
    }
    const samples = waveform.toArray();
    const recording = controller.complete({
      uri,
      durationMs: nativeDurationMs > 0 ? nativeDurationMs : undefined,
      waveform: samples.length > 0 ? samples : undefined,
    });
    if (recording) optionsRef.current.onComplete?.(recording);
  }, [closeSession, controller, recorder, waveform]);

  const cancel = useCallback(async () => {
    const session = sessionRef.current;
    if (!session) {
      controller.reset();
      return;
    }
    const alreadyEnding = session.ending !== undefined;
    session.ending = "cancel";
    if (session.live) {
      controller.reset();
      if (!alreadyEnding) await closeSession(session);
    }
    await session.closed;
  }, [closeSession, controller]);

  const pause = useCallback(async () => {
    if (!sessionRef.current?.live || !isCapturing()) return;
    try {
      recorder.pause();
      controller.pause();
    } catch (cause) {
      interrupt(recorder.uri ?? undefined, cause);
    }
  }, [controller, interrupt, isCapturing, recorder]);

  const resume = useCallback(async () => {
    if (controller.getSnapshot().state !== "paused") return;
    try {
      recorder.record();
      controller.resume();
    } catch (cause) {
      interrupt(recorder.uri ?? undefined, cause);
    }
  }, [controller, interrupt, recorder]);

  const lock = useCallback(() => {
    const session = sessionRef.current;
    if (!session || session.ending) return;
    if (!session.live) session.lockRequested = true;
    else if (controller.getSnapshot().state === "recording") controller.lock();
  }, [controller]);

  const reset = useCallback(() => {
    const { state } = controller.getSnapshot();
    if (state === "preview" || state === "error") controller.reset();
  }, [controller]);

  useEffect(() => {
    optionsRef.current = options;
    maximumListenerRef.current = () => void stop();
    statusListenerRef.current = (status) => {
      if (!status.isFinished) return;
      // A late event from the previous file must not end the current one.
      if (status.url && recorder.uri && status.url !== recorder.uri) return;
      interrupt(
        status.url ?? undefined,
        status.error ? new Error(status.error) : undefined,
      );
    };
  });

  useEffect(() => {
    controller.setLimits({ minimumDurationMs, maximumDurationMs });
  }, [controller, maximumDurationMs, minimumDurationMs]);

  useEffect(() => {
    if (!snapshot.error || reportedErrorRef.current === snapshot.error) return;
    reportedErrorRef.current = snapshot.error;
    optionsRef.current.onError?.(snapshot.error);
  }, [snapshot.error]);

  // Reconcile with native state, which can pause or resume on its own.
  useEffect(() => {
    if (!sessionRef.current?.live) return;
    if (isCapturing()) {
      if (!recorder.isRecording) {
        suspend();
        return;
      }
      if (recorderState.metering !== undefined)
        waveform.push(decibelsToAmplitude(recorderState.metering));
      controller.tick();
    } else if (
      controller.getSnapshot().state === "paused" &&
      recorder.isRecording
    ) {
      // expo-audio restarts paused recorders when the app returns to the
      // foreground. Only the user may turn the microphone back on.
      recorder.pause();
    }
  }, [controller, isCapturing, recorder, recorderState, suspend, waveform]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "background") suspend();
    });
    return () => subscription.remove();
  }, [suspend]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const session = sessionRef.current;
      if (session?.live && !session.ending) {
        session.ending = "cancel";
        void closeSession(session);
      }
    };
  }, [closeSession]);

  const active =
    snapshot.state === "recording" ||
    snapshot.state === "locked" ||
    snapshot.state === "paused";
  const visibleSnapshot: RecorderSnapshot = {
    ...snapshot,
    durationMs: active ? recorderState.durationMillis : snapshot.durationMs,
  };
  return {
    snapshot: visibleSnapshot,
    sample: decibelsToAmplitude(recorderState.metering ?? -60),
    start,
    stop,
    cancel,
    pause,
    resume,
    lock,
    reset,
  };
}
