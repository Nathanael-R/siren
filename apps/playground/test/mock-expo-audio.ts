import { useEffect, useState } from "react";

/**
 * A stand-in for expo-audio that keeps the native behavior the recorder hook
 * depends on: preparing without options reuses the file, stopping resets the
 * duration, and native code can pause or resume by itself.
 */
type Step = "permission" | "mode" | "prepare" | "stop";
type Status = { isFinished: boolean; url?: string | null; error?: string };

class FakeRecorder {
  id = "recorder";
  uri: string | null = null;
  isRecording = false;
  private files = 0;
  private elapsed = 0;
  private startedAt = 0;
  private phase: "idle" | "prepared" | "active" = "idle";

  prepareToRecordAsync = jest.fn(async (options?: unknown) => {
    await gate("prepare");
    if (options || !this.uri) this.uri = `file:///${++this.files}.m4a`;
    this.elapsed = 0;
    this.phase = "prepared";
  });
  record = jest.fn(() => {
    if (this.phase === "idle") throw new Error("not prepared");
    this.nativeResume();
  });
  pause = jest.fn(() => this.nativePause());
  stop = jest.fn(async () => {
    this.nativePause();
    await gate("stop");
    this.elapsed = 0;
    this.phase = "idle";
  });
  nativePause() {
    if (this.isRecording) this.elapsed += Date.now() - this.startedAt;
    this.isRecording = false;
  }
  nativeResume() {
    this.phase = "active";
    this.startedAt = Date.now();
    this.isRecording = true;
  }
  getStatus = () => ({
    canRecord: this.phase !== "idle",
    isRecording: this.isRecording,
    durationMillis:
      this.elapsed + (this.isRecording ? Date.now() - this.startedAt : 0),
    mediaServicesDidReset: false,
    url: this.uri,
    metering: metered && this.isRecording ? mockAudio.metering : undefined,
  });
}

let gates: Partial<Record<Step, Promise<void>>> = {};
let metered = false;
let listener: ((status: Status) => void) | undefined;
const gate = async (step: Step) => {
  await gates[step];
};

export const mockAudio = {
  recorder: new FakeRecorder(),
  metering: -60,
  mode: { allowsRecording: false },
  permission: { granted: true, canAskAgain: true },
  reset() {
    gates = {};
    this.recorder = new FakeRecorder();
    this.metering = -60;
    this.mode = { allowsRecording: false };
    this.permission = { granted: true, canAskAgain: true };
  },
  /** Blocks a native step until the returned function is called. */
  hold(step: Step) {
    let release = () => {};
    gates[step] = new Promise<void>((resolve) => {
      release = resolve;
    });
    return () => {
      delete gates[step];
      release();
    };
  },
  emitStatus: (status: Status) => listener?.(status),
};

export const mockModule = {
  RecordingPresets: { HIGH_QUALITY: { extension: ".m4a" } },
  AudioModule: {
    getRecordingPermissionsAsync: async () => {
      await gate("permission");
      return mockAudio.permission;
    },
    requestRecordingPermissionsAsync: async () => mockAudio.permission,
  },
  setAudioModeAsync: async (mode: { allowsRecording: boolean }) => {
    if (mode.allowsRecording) await gate("mode");
    mockAudio.mode = mode;
  },
  useAudioRecorder: (
    options: { isMeteringEnabled?: boolean },
    onStatus?: (status: Status) => void,
  ) => {
    const [recorder] = useState(() => mockAudio.recorder);
    metered = options.isMeteringEnabled ?? false;
    // Like expo-audio, only the first listener is ever used.
    useEffect(() => {
      listener = onStatus;
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return recorder;
  },
  useAudioRecorderState: (recorder: FakeRecorder, interval: number) => {
    const [state, setState] = useState(recorder.getStatus);
    useEffect(() => {
      const timer = setInterval(() => setState(recorder.getStatus()), interval);
      return () => clearInterval(timer);
    }, [interval, recorder]);
    return state;
  },
  useAudioPlayer: () => ({
    play: jest.fn(),
    pause: jest.fn(),
    seekTo: jest.fn(),
    setPlaybackRate: jest.fn(),
  }),
  useAudioPlayerStatus: () => ({
    playing: false,
    isLoaded: true,
    isBuffering: false,
    didJustFinish: false,
    currentTime: 0,
    duration: 1,
  }),
};
