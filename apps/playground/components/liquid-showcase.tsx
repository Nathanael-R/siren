import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Option } from "@/components/option";
import { ScenarioCard } from "@/components/scenario-card";
import { HoldToApprove } from "@/siren/components/hold-to-approve";
import { useScriptedReply } from "@/components/use-scripted-reply";
import { LiquidReply } from "@/siren/components/liquid-reply";
import { LiquidThinking } from "@/siren/components/liquid-thinking";

const card = "#F3F4F6";
const looks = [
  { name: "Honey", tint: "#FFB224", clarity: 0.78 },
  { name: "Solid coral", tint: "#FF6F5E", clarity: 0 },
  { name: "Clear water", tint: "#A9DCF0", clarity: 1 },
] as const;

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
          phase={reply.phase === "listing" ? "answering" : reply.phase}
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

const styles = StyleSheet.create({
  content: { padding: 16, gap: 14 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  reply: { minHeight: 280 },
});
