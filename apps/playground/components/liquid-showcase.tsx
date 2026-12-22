import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { ScenarioCard } from "@/components/scenario-card";
import { HoldToApprove } from "@/siren/components/hold-to-approve";
import {
  LiquidReply,
  type LiquidReplyPhase,
  type LiquidReplyStep,
} from "@/siren/components/liquid-reply";
import { LiquidThinking } from "@/siren/components/liquid-thinking";

const card = "#F3F4F6";
const answer =
  "Marlow House has a table for four on Friday at 7:30. Reviewers call it calm even when it is full, and it is a twelve minute walk from your last meeting.";
const allSteps: LiquidReplyStep[] = [
  { id: "calendar", label: "Reading your calendar", detail: "Free from 7" },
  { id: "search", label: "Searching nearby", detail: "38 places" },
  { id: "noise", label: "Checking noise reviews", detail: "9 quiet" },
  { id: "table", label: "Finding a table", detail: "7:30" },
];
const looks = [
  { name: "Honey", tint: "#FFB224", clarity: 0.78 },
  { name: "Solid coral", tint: "#FF6F5E", clarity: 0 },
  { name: "Clear water", tint: "#A9DCF0", clarity: 1 },
] as const;

/** Plays a scripted reply, so every run is the same and needs no API key. */
function useScriptedReply() {
  const [phase, setPhase] = useState<LiquidReplyPhase>("idle");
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
    after(3_600, () => setPhase("working"));
    [1_100, 1_800, 1_400, 1_100].forEach((ms, index) =>
      after(ms, () => setDone(index + 1)),
    );
    after(500, () => setPhase("answering"));
    answer
      .split(" ")
      .forEach((word, index) =>
        after(/[.,]$/.test(word) ? 260 : 85, () => setWords(index + 1)),
      );
    after(500, () => setPhase("approval"));
  }, [stop]);
  useEffect(() => stop, [stop]);
  return {
    phase,
    play,
    steps: allSteps.map((step, index) => ({ ...step, done: index < done })),
    text: answer.split(" ").slice(0, words).join(" "),
  };
}

export default function LiquidShowcase() {
  const reply = useScriptedReply();
  const [look, setLook] = useState<(typeof looks)[number]>(looks[0]);
  const [tilt, setTilt] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [run, setRun] = useState(0);
  const shared = {
    tint: look.tint,
    clarity: look.clarity,
    backgroundColor: card,
    tilt,
    reducedMotion: reduced ? true : undefined,
  };
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
    >
      <View style={styles.row}>
        {looks.map((item) => (
          <Option
            key={item.name}
            label={item.name}
            selected={item === look}
            onPress={() => setLook(item)}
          />
        ))}
        <Option
          label="Tilt"
          selected={tilt}
          onPress={() => setTilt((value) => !value)}
        />
        <Option
          label="Reduced motion"
          selected={reduced}
          onPress={() => setReduced((value) => !value)}
        />
      </View>
      <ScenarioCard
        title="Whole reply"
        description="One body of liquid from thinking to approval. Tilt the device while it runs."
      >
        <LiquidReply
          key={run}
          {...shared}
          phase={reply.phase}
          steps={reply.steps}
          text={reply.text}
          approval={{
            label: "Hold to book",
            approvedLabel: "Booked for Friday, 7:30",
            onApprove: () => {},
          }}
          style={styles.reply}
        />
        <Option
          label="Play reply"
          onPress={() => {
            setRun((value) => value + 1);
            reply.play();
          }}
        />
      </ScenarioCard>
      <ScenarioCard title="Thinking" description="Calm, then working hard.">
        <LiquidThinking {...shared} energy={0.15} label="Thinking" />
        <LiquidThinking {...shared} energy={1} label="Thinking hard" />
      </ScenarioCard>
      <ScenarioCard
        title="Hold to approve"
        description="Fills while held, drains when released early. The second one fails and drains by itself."
      >
        <HoldToApprove
          {...shared}
          label="Hold to send"
          approvedLabel="Sent"
          onApprove={() => {}}
        />
        <HoldToApprove
          {...shared}
          label="Hold to fail"
          pendingLabel="Trying"
          onApprove={() =>
            new Promise((_, reject) =>
              setTimeout(() => reject(new Error("Simulated failure")), 900),
            )
          }
          onError={() => {}}
        />
      </ScenarioCard>
    </ScrollView>
  );
}

function Option({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={[styles.option, selected && styles.selected]}
    >
      <Text style={selected && styles.selectedText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 14 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  reply: { minHeight: 280 },
  option: {
    minHeight: 44,
    paddingHorizontal: 14,
    alignSelf: "flex-start",
    justifyContent: "center",
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#8B929E",
  },
  selected: { backgroundColor: "#15171A" },
  selectedText: { color: "#FFFFFF" },
});
