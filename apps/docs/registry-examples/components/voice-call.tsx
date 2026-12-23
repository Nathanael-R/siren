import type { Uniforms } from "@shopify/react-native-skia";
import * as Haptics from "expo-haptics";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  FadeInDown,
  ReduceMotion,
  useDerivedValue,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";
import { ShaderView, rgb } from "../light/shader-view";
import { shouldReduceMotion } from "../motion";
import { useAnnouncement } from "../reply/use-announcement";
import type { SoundPlayer } from "../sounds/cues";
import { tideShader } from "../voice/tide-shader";
import { MotionPressable } from "./motion-pressable";

export type VoiceCallState =
  "idle" | "connecting" | "listening" | "thinking" | "speaking" | "ended";

export type VoiceCallProps = {
  /** Owned by your voice session. */
  state: VoiceCallState;
  /**
   * Loudness of each side, from 0 to 1. Pass shared values to avoid a render
   * per audio frame.
   */
  inputLevel?: number | SharedValue<number>;
  outputLevel?: number | SharedValue<number>;
  muted?: boolean;
  /** Words on screen, such as what the assistant is saying. */
  caption?: string;
  elapsedMs?: number;
  onMuteChange?: (muted: boolean) => void;
  onEnd?: () => void;
  /** Runs once the light has closed after `state` becomes `ended`. */
  onClosed?: () => void;
  /** From `useInterfaceSounds`. Plays hello, goodbye, mute, and unmute. */
  sounds?: SoundPlayer;
  /** Three colors for each side. */
  personColors?: readonly [string, string, string];
  assistantColors?: readonly [string, string, string];
  backgroundColor?: string;
  textColor?: string;
  labels?: Partial<
    Record<VoiceCallState | "muted" | "mute" | "unmute" | "end", string>
  >;
  paused?: boolean;
  reducedMotion?: boolean;
  style?: StyleProp<ViewStyle>;
};

const cool = ["#549EFF", "#6BDBDB", "#B8CCFF"] as const;
const warm = ["#FF785C", "#FFBA54", "#FFA8C2"] as const;
const defaults = {
  idle: "Voice call",
  connecting: "Connecting",
  listening: "Listening",
  thinking: "Thinking",
  speaking: "Speaking",
  ended: "Call ended",
  muted: "Muted",
  mute: "Mute",
  unmute: "Unmute",
  end: "End",
};
const closingMs = 1_550;
const wordEnter = FadeInDown.duration(320).reduceMotion(ReduceMotion.System);

function useLevel(level: number | SharedValue<number>): SharedValue<number> {
  const own = useSharedValue(typeof level === "number" ? level : 0);
  useEffect(() => {
    if (typeof level === "number") own.set(level);
  }, [level, own]);
  return typeof level === "number" ? own : level;
}

export function VoiceCall({
  state,
  inputLevel = 0,
  outputLevel = 0,
  muted = false,
  caption = "",
  elapsedMs,
  onMuteChange,
  onEnd,
  onClosed,
  sounds,
  personColors = cool,
  assistantColors = warm,
  backgroundColor = "#FFFEFB",
  textColor = "#14151D",
  labels,
  paused = false,
  reducedMotion,
  style,
}: VoiceCallProps) {
  const systemReducedMotion = useReducedMotion();
  const reduce = shouldReduceMotion(reducedMotion, systemReducedMotion);
  const text = { ...defaults, ...labels };
  const [size, setSize] = useState({ width: 0, height: 0 });
  const input = useLevel(inputLevel);
  const output = useLevel(outputLevel);

  const scene = useSharedValue({ state, muted, reduce });
  useEffect(
    () => scene.set({ state, muted, reduce }),
    [muted, reduce, scene, state],
  );
  const light = useSharedValue({
    time: 0,
    person: 0,
    assistant: 0,
    thinking: 0,
    closing: 0,
    live: 0,
    muted: 0,
  });
  const loop = useFrameCallback(({ timeSincePreviousFrame }) => {
    const dt = Math.min(0.05, (timeSincePreviousFrame ?? 16) / 1000);
    const now = scene.get();
    const last = light.get();
    // Rises quickly and falls slowly, so light breathes instead of flickering.
    const follow = (from: number, to: number, up: number, down: number) =>
      from + (to - from) * (1 - Math.exp(-dt * (to > from ? up : down)));
    const calls = now.state !== "idle" && now.state !== "ended";
    const heard =
      now.muted || !calls ? 0 : Math.min(1, Math.max(0, input.get()));
    const said = calls ? Math.min(1, Math.max(0, output.get())) : 0;
    const waiting = now.state === "connecting" ? 0.2 : 0;
    // Reduced Motion keeps who is speaking visible, without the pulsing.
    const steady = (level: number) =>
      now.reduce ? (level > 0.08 ? 0.45 : 0) : level;
    light.set({
      time: last.time + dt * (now.reduce ? 0.12 : 1),
      person: follow(last.person, Math.max(waiting, steady(heard)), 13, 3.6),
      assistant: follow(
        last.assistant,
        Math.max(waiting, steady(said)),
        11,
        3.4,
      ),
      thinking: follow(
        last.thinking,
        now.state === "thinking" ? 1 : 0,
        3.2,
        3.4,
      ),
      closing:
        now.state === "ended"
          ? Math.min(1, last.closing + (dt * 1000) / closingMs)
          : 0,
      live: follow(last.live, now.state === "idle" ? 0.42 : 1, 2.6, 3),
      muted: follow(last.muted, now.muted ? 1 : 0, 5, 5),
    });
  }, false);
  useEffect(() => {
    loop.setActive(!paused);
    return () => loop.setActive(false);
  }, [loop, paused]);

  const look = useMemo(() => {
    const [red = 1, green = 1, blue = 1] = rgb(backgroundColor);
    return {
      size: [size.width / softness, size.height / softness],
      night: red * 0.3 + green * 0.6 + blue * 0.1 < 0.4 ? 1 : 0,
      cool: personColors.flatMap(rgb),
      warm: assistantColors.flatMap(rgb),
    };
  }, [assistantColors, backgroundColor, personColors, size]);
  const uniforms = useDerivedValue<Uniforms>(
    () => ({ ...light.get(), ...look }),
    [look],
  );

  const latest = useRef({ sounds, onClosed });
  useEffect(() => {
    latest.current = { sounds, onClosed };
  });
  const before = useRef(state);
  useEffect(() => {
    const from = before.current;
    before.current = state;
    if (from === state) return;
    if (state === "connecting") latest.current.sounds?.play("hello");
    if (state !== "ended") return;
    latest.current.sounds?.play("goodbye");
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft);
    const timer = setTimeout(
      () => latest.current.onClosed?.(),
      reduce ? 300 : closingMs,
    );
    return () => clearTimeout(timer);
  }, [reduce, state]);

  const status = muted && state === "listening" ? text.muted : text[state];
  useAnnouncement(state === "idle" ? undefined : status);
  const inCall = state !== "idle" && state !== "ended";
  const color = { color: textColor };
  const words = caption.split(/\s+/).filter(Boolean);
  return (
    <View
      onLayout={({ nativeEvent: { layout } }) =>
        setSize({ width: layout.width, height: layout.height })
      }
      style={[styles.root, { backgroundColor }, style]}
    >
      <ShaderView
        source={tideShader}
        uniforms={uniforms}
        width={size.width}
        height={size.height}
        softness={softness}
        style={StyleSheet.absoluteFill}
      />
      <Text style={[styles.time, color]}>
        {elapsedMs === undefined || state === "idle" ? "" : clock(elapsedMs)}
      </Text>
      <View style={styles.middle}>
        <View accessible accessibilityLabel={caption} style={styles.caption}>
          {words.map((word, index) => (
            <Animated.Text
              // A word that grows while streaming keeps its place.
              key={index}
              entering={reduce ? undefined : wordEnter}
              style={[styles.word, color]}
            >
              {word}
            </Animated.Text>
          ))}
        </View>
        <Text
          style={[styles.status, color, state === "ended" && styles.belowLine]}
        >
          {status}
        </Text>
      </View>
      <View style={styles.bar}>
        {inCall && onMuteChange ? (
          <MotionPressable
            accessibilityLabel={muted ? text.unmute : text.mute}
            accessibilityState={{ selected: muted }}
            onPress={() => {
              sounds?.play(muted ? "unmute" : "mute");
              onMuteChange(!muted);
            }}
            reducedMotion={reduce}
            style={[
              styles.button,
              styles.mute,
              {
                borderColor: textColor,
                backgroundColor: muted ? textColor : backgroundColor,
              },
            ]}
          >
            <Text
              style={[
                styles.buttonText,
                { color: muted ? backgroundColor : textColor },
              ]}
            >
              {muted ? text.unmute : text.mute}
            </Text>
          </MotionPressable>
        ) : null}
        {inCall && onEnd ? (
          <MotionPressable
            accessibilityLabel={text.end}
            onPress={onEnd}
            reducedMotion={reduce}
            style={[styles.button, styles.end]}
          >
            <Text style={[styles.buttonText, styles.endText]}>{text.end}</Text>
          </MotionPressable>
        ) : null}
      </View>
    </View>
  );
}

const softness = 3;

function clock(elapsedMs: number): string {
  const seconds = Math.max(0, Math.floor(elapsedMs / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

const styles = StyleSheet.create({
  root: { minHeight: 480, padding: 20, overflow: "hidden" },
  time: {
    alignSelf: "flex-end",
    minHeight: 20,
    fontSize: 15,
    fontVariant: ["tabular-nums"],
  },
  middle: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14 },
  caption: {
    minHeight: 96,
    width: "100%",
    maxWidth: 330,
    flexDirection: "row",
    flexWrap: "wrap",
    // Fixed to the start, so words already read never move.
    columnGap: 6,
  },
  word: { fontSize: 24, lineHeight: 33 },
  status: { fontSize: 15 },
  belowLine: { transform: [{ translateY: 44 }] },
  bar: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  button: {
    minHeight: 56,
    minWidth: 84,
    paddingHorizontal: 22,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 28,
  },
  buttonText: { fontSize: 16, fontWeight: "600" },
  mute: { borderWidth: 1 },
  end: { backgroundColor: "#D93A40" },
  endText: { color: "#FFFFFF" },
});
