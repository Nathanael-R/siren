import { useCallback, useEffect, useRef, useState } from "react";

type ScriptPhase =
  "idle" | "thinking" | "working" | "answering" | "listing" | "approval";
type ScriptStep = { id: string; label: string; detail: string };

const defaultAnswer =
  "Marlow House has a table for four on Friday at 7:30. Reviewers call it calm even when it is full, and it is a twelve minute walk from your last meeting.";
const allSteps: ScriptStep[] = [
  { id: "calendar", label: "Reading your calendar", detail: "Free from 7" },
  { id: "search", label: "Searching nearby", detail: "38 places" },
  { id: "noise", label: "Checking noise reviews", detail: "9 quiet" },
  { id: "table", label: "Finding a table", detail: "7:30" },
];
/** Plays a scripted reply, so every run is the same and needs no API key. */
export function useScriptedReply({
  steps = true,
  listing = false,
  answer = defaultAnswer,
}: { steps?: boolean; listing?: boolean; answer?: string } = {}) {
  const [phase, setPhase] = useState<ScriptPhase>("idle");
  const [done, setDone] = useState(0);
  const [words, setWords] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const stop = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);
  const play = useCallback(() => {
    stop();
    setDone(0);
    setWords(0);
    setPhase("thinking");
    let at = 0;
    const after = (ms: number, run: () => void) => {
      at += ms;
      timers.current.push(setTimeout(run, at));
    };
    if (steps) {
      after(3_600, () => setPhase("working"));
      [1_100, 1_800, 1_400, 1_100].forEach((ms, index) =>
        after(ms, () => setDone(index + 1)),
      );
    }
    after(steps ? 500 : 3_600, () => setPhase("answering"));
    answer
      .split(" ")
      .forEach((word, index) =>
        after(/[.,]$/.test(word) ? 260 : 85, () => setWords(index + 1)),
      );
    if (listing) {
      after(700, () => setPhase("listing"));
      after(6_500, () => setPhase("approval"));
    } else after(500, () => setPhase("approval"));
  }, [answer, listing, steps, stop]);
  useEffect(() => stop, [stop]);
  return {
    phase,
    play,
    steps: allSteps.map((step, index) => ({ ...step, done: index < done })),
    text: answer.split(" ").slice(0, words).join(" "),
  };
}
