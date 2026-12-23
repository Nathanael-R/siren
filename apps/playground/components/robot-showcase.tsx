import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Option } from "@/components/option";
import { ScenarioCard } from "@/components/scenario-card";
import { useScriptedReply } from "@/components/use-scripted-reply";
import {
  RobotReply,
  type RobotReplyPhase,
} from "@/siren/components/robot-reply";

const items = [
  { id: "marlow", label: "Marlow House", detail: "7:30" },
  { id: "fern", label: "Fern and Salt", detail: "8:00" },
  { id: "study", label: "The Study", detail: "6:45" },
];
const listAnswer =
  "I checked 38 restaurants near your last meeting. Three are quiet and have a table for four on Friday.";
const longAnswer = Array(5).fill(listAnswer).join(" ");
const approval = {
  label: "Hold to book Marlow House",
  approvedLabel: "Booked for Friday, 7:30",
  onApprove: () => {},
};
const looks = [
  { name: "Tomato", tint: "#FF5B3D", dark: false },
  { name: "Mint", tint: "#3ECFAE", dark: false },
  { name: "Night", tint: "#FFC02E", dark: true },
] as const;
const stills: RobotReplyPhase[] = ["thinking", "listing", "approval"];

export default function RobotShowcase() {
  const reply = useScriptedReply({
    steps: false,
    listing: true,
    answer: listAnswer,
  });
  const long = useScriptedReply({ answer: longAnswer });
  const [look, setLook] = useState<(typeof looks)[number]>(looks[0]);
  const [tilt, setTilt] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [still, setStill] = useState<RobotReplyPhase>("thinking");
  const surface = look.dark ? "#14151C" : "#F3F4F6";
  const shared = {
    tint: look.tint,
    backgroundColor: surface,
    textColor: look.dark ? "#F2F1EE" : "#15171A",
    tilt,
    reducedMotion: reduced ? true : undefined,
    style: styles.reply,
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
        title="Whole robot reply"
        description="Walks as words stream, lights the list, then jumps to the button."
      >
        <View style={[styles.surface, { backgroundColor: surface }]}>
          <RobotReply
            {...shared}
            phase={reply.phase}
            text={reply.text}
            items={items}
            approval={approval}
          />
        </View>
        <Option label="Play reply" onPress={reply.play} />
      </ScenarioCard>
      <ScenarioCard
        title="Tools and a long answer"
        description="Lights each running step, walks six lines, then leaves until the end."
      >
        <View style={[styles.surface, { backgroundColor: surface }]}>
          <RobotReply
            {...shared}
            phase={long.phase}
            steps={long.steps}
            text={long.text}
            approval={approval}
          />
        </View>
        <Option label="Play long reply" onPress={long.play} />
      </ScenarioCard>
      <ScenarioCard title="Jump to a phase">
        <View style={styles.row}>
          {stills.map((phase) => (
            <Option
              key={phase}
              label={phase}
              selected={phase === still}
              onPress={() => setStill(phase)}
            />
          ))}
        </View>
        <View style={[styles.surface, { backgroundColor: surface }]}>
          <RobotReply
            {...shared}
            phase={still}
            text={listAnswer}
            items={items}
            approval={approval}
          />
        </View>
      </ScenarioCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 14 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  surface: { marginHorizontal: -8, padding: 16, borderRadius: 18 },
  reply: { minHeight: 340 },
});
