import { useCallback, useEffect, useState } from "react";
import {
  useFrameCallback,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";
import type { VoiceCallState } from "@/siren/components/voice-call";

const lines = [
  "Hi, good to hear you. What’s on your mind?",
  "That makes sense. Want me to find a quiet place for four on Friday?",
  "Marlow House has a table at half past seven.",
];

/** Stands in for a real voice session: two people taking turns to talk. */
export function useScriptedCall(): {
  state: VoiceCallState;
  caption: string;
  elapsedMs: number;
  input: SharedValue<number>;
  output: SharedValue<number>;
  start: () => void;
  end: () => void;
  reset: () => void;
} {
  const [state, setState] = useState<VoiceCallState>("idle");
  const [turn, setTurn] = useState(0);
  const [count, setCount] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const line = lines[turn % lines.length]!;
  const words = line.split(" ");
  const talking = useSharedValue<VoiceCallState>("idle");
  const input = useSharedValue(0);
  const output = useSharedValue(0);
  useEffect(() => talking.set(state), [state, talking]);
  // Speech has syllables, phrases, and breaths.
  const loop = useFrameCallback(({ timeSinceFirstFrame }) => {
    const time = timeSinceFirstFrame / 1000;
    const level =
      (0.5 + 0.5 * Math.sin(time * 11)) *
      (0.62 + 0.38 * Math.sin(time * 4.3)) *
      (Math.sin(time * 1.25) > -0.72 ? 1 : 0.12);
    input.set(talking.get() === "listening" ? level : 0);
    output.set(talking.get() === "speaking" ? level : 0);
  }, false);
  const inCall = state !== "idle" && state !== "ended";
  useEffect(() => {
    loop.setActive(inCall);
    return () => loop.setActive(false);
  }, [inCall, loop]);
  useEffect(() => {
    if (!inCall) return;
    const timer = setInterval(() => setElapsedMs((ms) => ms + 1_000), 1_000);
    return () => clearInterval(timer);
  }, [inCall]);
  useEffect(() => {
    const later = (ms: number, act: () => void) => {
      const timer = setTimeout(act, ms);
      return () => clearTimeout(timer);
    };
    if (state === "connecting") return later(1_100, () => setState("speaking"));
    if (state === "listening") return later(3_000, () => setState("thinking"));
    if (state === "thinking")
      return later(2_400, () => {
        setTurn((value) => value + 1);
        setCount(0);
        setState("speaking");
      });
    if (state === "speaking")
      return count < words.length
        ? later(270, () => setCount((value) => value + 1))
        : later(700, () => setState("listening"));
  }, [count, state, words.length]);
  const start = useCallback(() => {
    setTurn(0);
    setCount(0);
    setElapsedMs(0);
    setState("connecting");
  }, []);
  const end = useCallback(() => setState("ended"), []);
  const reset = useCallback(() => setState("idle"), []);
  return {
    state,
    caption: state === "speaking" ? words.slice(0, count).join(" ") : "",
    elapsedMs,
    input,
    output,
    start,
    end,
    reset,
  };
}
