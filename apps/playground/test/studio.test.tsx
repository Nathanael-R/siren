import { act, fireEvent, render } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { DarkroomImage } from "../siren/components/darkroom-image";
import { EffortDial } from "../siren/components/effort-dial";
import { FoldLoader } from "../siren/components/fold-loader";
import { HaloSpinner } from "../siren/components/halo-spinner";
import { MurmurLoader } from "../siren/components/murmur-loader";
import {
  PromptComposer,
  type PromptComposerProps,
} from "../siren/components/prompt-composer";
import { SourceFan } from "../siren/components/source-fan";
import { UndoFuse } from "../siren/components/undo-fuse";
import { VoiceCall, type VoiceCallProps } from "../siren/components/voice-call";
import { useInterfaceSounds } from "../siren/hooks/use-interface-sounds";
import type { SoundPlayer } from "../siren/sounds/cues";

const mockImage = { current: null as object | null };
jest.mock("@shopify/react-native-skia", () => ({
  ...require("./mock-skia").mockSkia,
  useImage: () => mockImage.current,
}));
// Frame callbacks need the native UI runtime. The simulations have own tests.
jest.mock("react-native-reanimated", () =>
  Object.setPrototypeOf(
    { __esModule: true, useFrameCallback: () => ({ setActive: () => {} }) },
    jest.requireActual("react-native-reanimated"),
  ),
);
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Soft: "soft" },
  NotificationFeedbackType: { Success: "success" },
}));
const mockPlayers: {
  uri: string;
  volume: number;
  play: jest.Mock;
  seekTo: jest.Mock;
  remove: jest.Mock;
}[] = [];
jest.mock("expo-audio", () => ({
  createAudioPlayer: ({ uri }: { uri: string }) => {
    const player = {
      uri,
      volume: 1,
      play: jest.fn(),
      seekTo: jest.fn(async () => {}),
      remove: jest.fn(),
    };
    mockPlayers.push(player);
    return player;
  },
}));

const announce = jest
  .spyOn(AccessibilityInfo, "announceForAccessibility")
  .mockImplementation(() => {});
const reading = jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled");
const sounds = { play: jest.fn() } satisfies SoundPlayer;
beforeEach(() => {
  jest.useFakeTimers();
  reading.mockResolvedValue(false);
  announce.mockClear();
  sounds.play.mockClear();
  mockPlayers.length = 0;
  mockImage.current = null;
});
afterEach(() => jest.useRealTimers());
const played = () => sounds.play.mock.calls.map(([cue]) => cue);
const wait = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });

describe("VoiceCall", () => {
  const call = (overrides: Partial<VoiceCallProps>) => (
    <VoiceCall
      state="idle"
      sounds={sounds}
      onEnd={() => {}}
      onMuteChange={() => {}}
      {...overrides}
    />
  );

  it("says hello and goodbye once, and closes after the light does", async () => {
    const onClosed = jest.fn();
    const screen = render(call({ onClosed }));
    expect(screen.queryByRole("button", { name: "End" })).toBeNull();
    for (const state of ["connecting", "speaking", "listening"] as const)
      screen.rerender(call({ state, onClosed: () => onClosed() }));
    screen.rerender(call({ state: "ended", onClosed: () => onClosed() }));
    // A new callback or render must not repeat the tone.
    screen.rerender(call({ state: "ended", onClosed: () => onClosed() }));
    expect(played()).toEqual(["hello", "goodbye"]);
    await wait(1_000);
    expect(onClosed).not.toHaveBeenCalled();
    await wait(1_000);
    expect(onClosed).toHaveBeenCalledTimes(1);
    expect(announce.mock.calls.map(([text]) => text)).toEqual([
      "Connecting",
      "Speaking",
      "Listening",
      "Call ended",
    ]);
  });

  it("asks to mute, shows it, and keeps the caption readable", () => {
    const onMuteChange = jest.fn();
    const screen = render(
      call({ state: "listening", caption: "Hello there", onMuteChange }),
    );
    expect(screen.getByLabelText("Hello there")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Mute" }));
    expect(onMuteChange).toHaveBeenCalledWith(true);
    screen.rerender(call({ state: "listening", muted: true, onMuteChange }));
    expect(screen.getByText("Muted")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Unmute" }));
    expect(onMuteChange).toHaveBeenLastCalledWith(false);
    expect(played()).toEqual(["mute", "unmute"]);
  });
});

it("tells screen readers whether loaders are busy", () => {
  const screen = render(
    <>
      <HaloSpinner accessibilityLabel="Searching" />
      <MurmurLoader status="done" />
      <FoldLoader />
    </>,
  );
  const busy = (name: string) =>
    screen.getByRole("progressbar", { name }).props.accessibilityState.busy;
  expect(busy("Searching")).toBe(true);
  expect(busy("Done")).toBe(false);
  expect(busy("Loading")).toBe(true);
});

describe("DarkroomImage", () => {
  it("waits for a real image, develops once, and starts over", async () => {
    const onDeveloped = jest.fn();
    const image = (progress?: number) => (
      <DarkroomImage
        source="x"
        alt="Hills"
        progress={progress}
        durationMs={2_000}
        onDeveloped={onDeveloped}
        // A new style, because loading an image rerenders the real one.
        style={{}}
      />
    );
    const screen = render(image());
    await wait(10_000);
    expect(onDeveloped).not.toHaveBeenCalled();
    mockImage.current = {};
    screen.rerender(image());
    await wait(1_900);
    expect(onDeveloped).not.toHaveBeenCalled();
    await wait(200);
    screen.rerender(image());
    expect(onDeveloped).toHaveBeenCalledTimes(1);
    screen.rerender(image(0.4));
    await wait(5_000);
    expect(
      screen.getByRole("image", { name: "Hills" }).props.accessibilityState,
    ).toEqual({ busy: true });
    screen.rerender(image(1));
    await wait(500);
    expect(onDeveloped).toHaveBeenCalledTimes(2);
  });
});

describe("PromptComposer", () => {
  it("is one button that speaks, sends, and stops", () => {
    const actions = {
      onChangeText: jest.fn(),
      onSend: jest.fn(),
      onStop: jest.fn(),
      onSpeak: jest.fn(),
    };
    const composer = (props: Partial<PromptComposerProps>) => (
      <PromptComposer value="" sounds={sounds} {...actions} {...props} />
    );
    const screen = render(composer({}));
    fireEvent.press(screen.getByRole("button", { name: "Speak" }));
    screen.rerender(composer({ value: "  hello " }));
    fireEvent.press(screen.getByRole("button", { name: "Send" }));
    screen.rerender(composer({ value: "next question", status: "busy" }));
    fireEvent.press(screen.getByRole("button", { name: "Stop" }));
    expect(actions.onSpeak).toHaveBeenCalledTimes(1);
    expect(actions.onSend.mock.calls).toEqual([["hello"]]);
    expect(actions.onStop).toHaveBeenCalledTimes(1);
    expect(played()).toEqual(["unmute", "send", "stop"]);
    screen.rerender(composer({ onSpeak: undefined }));
    fireEvent.press(screen.getByRole("button", { name: "Send" }));
    expect(actions.onSend).toHaveBeenCalledTimes(1);
  });
});

it("turns the effort dial without a gesture, and stops at each end", () => {
  const onChange = jest.fn();
  const options = [
    { value: "a", label: "Quick" },
    { value: "b", label: "Deep", detail: "Works through it" },
  ];
  const dial = (value: string) => (
    <GestureHandlerRootView>
      <EffortDial
        options={options}
        value={value}
        onChange={onChange}
        sounds={sounds}
      />
    </GestureHandlerRootView>
  );
  const screen = render(dial("a"));
  const turn = (actionName: string) =>
    fireEvent(screen.getByLabelText("Thinking effort"), "accessibilityAction", {
      nativeEvent: { actionName },
    });
  turn("decrement");
  expect(onChange).not.toHaveBeenCalled();
  turn("increment");
  expect(onChange.mock.calls).toEqual([["b"]]);
  screen.rerender(dial("b"));
  expect(
    screen.getByLabelText("Thinking effort").props.accessibilityValue,
  ).toEqual({ text: "Deep, Works through it" });
  turn("increment");
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(played()).toEqual(["tick"]);
});

it("opens sources, picks one, and closes again", () => {
  const onOpen = jest.fn();
  const sources = [
    { id: "a", title: "Dining survey", origin: "city.example" },
    { id: "b", title: "Reader letters" },
  ];
  const screen = render(<SourceFan sources={sources} onOpen={onOpen} />);
  fireEvent(
    screen.getByRole("button", { name: "2 sources" }),
    "accessibilityAction",
    { nativeEvent: { actionName: "activate" } },
  );
  fireEvent.press(
    screen.getByRole("button", { name: "Dining survey, city.example" }),
  );
  fireEvent.press(screen.getByRole("button", { name: "Open" }));
  expect(onOpen).toHaveBeenCalledWith(sources[0]);
  fireEvent.press(screen.getByRole("button", { name: "Close" }));
  expect(screen.getByRole("button", { name: "2 sources" })).toBeTruthy();
});

describe("UndoFuse", () => {
  const fuse = (onExpire: () => void, onUndo: () => void) => (
    <UndoFuse
      title="Sending"
      expiredTitle="Sent"
      undoneTitle="Kept as a draft"
      durationMs={5_000}
      onExpire={onExpire}
      onUndo={onUndo}
      sounds={sounds}
    />
  );

  it("expires once, even while the parent keeps rendering", async () => {
    const [onExpire, onUndo] = [jest.fn(), jest.fn()];
    const screen = render(fuse(onExpire, onUndo));
    await wait(0);
    await wait(3_000);
    screen.rerender(fuse(() => onExpire(), onUndo));
    await wait(1_900);
    expect(onExpire).not.toHaveBeenCalled();
    await wait(200);
    await wait(20_000);
    expect(onExpire).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Sent")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("never expires after undo, or after it is gone", async () => {
    const [onExpire, onUndo] = [jest.fn(), jest.fn()];
    const screen = render(fuse(onExpire, onUndo));
    await wait(0);
    await wait(1_000);
    fireEvent.press(screen.getByRole("button", { name: "Undo" }));
    await wait(20_000);
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Kept as a draft")).toBeTruthy();
    const other = render(fuse(onExpire, onUndo));
    await wait(1_000);
    other.unmount();
    await wait(20_000);
    expect(onExpire).not.toHaveBeenCalled();
  });

  it("gives screen readers longer", async () => {
    reading.mockResolvedValue(true);
    const onExpire = jest.fn();
    render(fuse(onExpire, () => {}));
    await wait(0);
    await wait(15_000);
    expect(onExpire).not.toHaveBeenCalled();
    await wait(6_000);
    expect(onExpire).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith("Sending. Undo");
  });
});

it("makes each sound once, reuses it, and lets go of it", () => {
  const box = { play: (_: Parameters<SoundPlayer["play"]>[0]) => {} };
  function Sounds(options: Parameters<typeof useInterfaceSounds>[0]) {
    const { play } = useInterfaceSounds(options);
    box.play = play;
    return null;
  }
  const screen = render(<Sounds volume={0.5} />);
  box.play("goodbye");
  box.play("goodbye");
  expect(mockPlayers).toHaveLength(1);
  expect(mockPlayers[0]!.uri).toMatch(/^data:audio\/wav;base64,/);
  expect(mockPlayers[0]!.volume).toBe(0.5);
  expect(mockPlayers[0]!.play).toHaveBeenCalledTimes(2);
  screen.rerender(<Sounds goodbye="glass" />);
  box.play("goodbye");
  expect(mockPlayers).toHaveLength(2);
  screen.rerender(<Sounds enabled={false} />);
  box.play("tick");
  expect(mockPlayers).toHaveLength(2);
  screen.unmount();
  for (const player of mockPlayers) expect(player.remove).toHaveBeenCalled();
});
