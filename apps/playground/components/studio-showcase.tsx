import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import { Option } from "@/components/option";
import { samplePrint } from "@/components/sample-print";
import { useScriptedCall } from "@/components/use-scripted-call";
import { DarkroomImage } from "@/siren/components/darkroom-image";
import { EffortDial } from "@/siren/components/effort-dial";
import { FoldLoader } from "@/siren/components/fold-loader";
import { HaloSpinner } from "@/siren/components/halo-spinner";
import { MurmurLoader } from "@/siren/components/murmur-loader";
import { PromptComposer } from "@/siren/components/prompt-composer";
import { SourceFan } from "@/siren/components/source-fan";
import { UndoFuse } from "@/siren/components/undo-fuse";
import { VoiceCall } from "@/siren/components/voice-call";
import { useInterfaceSounds } from "@/siren/hooks/use-interface-sounds";
import type { Goodbye, SoundCue } from "@/siren/sounds/cues";

const efforts = [
  { value: "instant", label: "Instant", detail: "Answers straight away" },
  { value: "quick", label: "Quick", detail: "A moment’s thought" },
  { value: "balanced", label: "Balanced", detail: "Thinks, then answers" },
  { value: "deep", label: "Deep", detail: "Works through it" },
  { value: "relentless", label: "Relentless", detail: "Checks its own work" },
];
const sources = [
  { id: "f", title: "Notes on quiet rooms", origin: "fieldnotes.example" },
  { id: "c", title: "City dining survey", origin: "citydesk.example" },
  { id: "m", title: "Map of evening noise", origin: "maps.example" },
  { id: "t", title: "Table times this week", origin: "tables.example" },
  { id: "r", title: "Reader letters", origin: "readers.example" },
];
const answer =
  "Start with the smallest version you could show someone tomorrow, then let their first question decide what comes next.";
const goodbyes: Goodbye[] = ["soft", "wood", "glass"];
const small: SoundCue[] = ["hello", "mute", "send", "tick", "undo", "done"];

export default function StudioShowcase() {
  const [sound, setSound] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [dark, setDark] = useState(false);
  const [goodbye, setGoodbye] = useState<Goodbye>("soft");
  const sounds = useInterfaceSounds({ enabled: sound, goodbye });
  const reducedMotion = reduced ? true : undefined;
  const call = useScriptedCall();
  const [muted, setMuted] = useState(false);
  const [halo, finishHalo] = useMoment(2_600);
  const [murmur, finishMurmur] = useMoment(2_800);
  const [hurry, hurryFold] = useMoment(2_400);
  const [effort, setEffort] = useState("balanced");
  const [fuse, setFuse] = useState(0);
  const [opened, setOpened] = useState("");
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.wall}
    >
      <View style={styles.settings}>
        <Option
          label="Sound"
          selected={sound}
          onPress={() => setSound((value) => !value)}
        />
        <Option
          label="Reduced motion"
          selected={reduced}
          onPress={() => setReduced((value) => !value)}
        />
        <Option
          label="Dark call"
          selected={dark}
          onPress={() => setDark((value) => !value)}
        />
      </View>
      <View style={styles.full}>
        <VoiceCall
          state={call.state}
          inputLevel={call.input}
          outputLevel={call.output}
          muted={muted}
          onMuteChange={setMuted}
          caption={call.caption}
          elapsedMs={call.elapsedMs}
          onEnd={call.end}
          onClosed={() => {
            setMuted(false);
            call.reset();
          }}
          sounds={sounds}
          backgroundColor={dark ? "#0B0C12" : "#FFFEFB"}
          textColor={dark ? "#F5F3EE" : "#14151D"}
          reducedMotion={reducedMotion}
        />
        {call.state === "idle" ? (
          <Pressable
            accessibilityRole="button"
            onPress={call.start}
            style={[styles.start, dark && styles.startDark]}
          >
            <Text style={[styles.startText, dark && styles.ink]}>
              Start call
            </Text>
          </Pressable>
        ) : null}
      </View>

      <Tile title="Halo" color="#15161F" light onPress={finishHalo}>
        <View style={styles.sizes}>
          {[72, 32, 16].map((size) => (
            <HaloSpinner
              key={size}
              size={size}
              status={halo ? "done" : "busy"}
              reducedMotion={reducedMotion}
            />
          ))}
        </View>
      </Tile>
      <Tile title="Murmur" color="#A9CAFF" onPress={finishMurmur}>
        <MurmurLoader
          size={150}
          status={murmur ? "done" : "busy"}
          reducedMotion={reducedMotion}
        />
      </Tile>
      <Tile title="Endless fold" color="#FFD451" onPress={hurryFold}>
        <FoldLoader
          size={140}
          speed={hurry ? 1.8 : 0.75}
          reducedMotion={reducedMotion}
        />
      </Tile>
      <Darkroom reducedMotion={reducedMotion} />

      <Tile title="One-button composer" color="#E9E4D8" wide>
        <Composer sounds={sounds} reducedMotion={reducedMotion} />
      </Tile>
      <Tile title="Effort dial" color="#FFB49C" wide>
        <EffortDial
          options={efforts}
          value={effort}
          onChange={setEffort}
          litColor="#FFFFFF"
          sounds={sounds}
          reducedMotion={reducedMotion}
        />
      </Tile>
      <Tile title="Source fan" color="#FFC6D5" wide>
        <SourceFan
          sources={sources}
          onOpen={({ title }) => setOpened(`Opened ${title}`)}
          sounds={sounds}
          reducedMotion={reducedMotion}
          style={styles.stretch}
        />
        {opened ? <Text>{opened}</Text> : null}
      </Tile>
      <Tile title="Undo fuse" color="#24314F" light wide>
        <UndoFuse
          key={fuse}
          title="Sending your reply to Dana"
          detail="Friday at 7:30 works for all of us."
          expiredTitle="Sent to Dana"
          undoneTitle="Kept as a draft"
          onExpire={() => {}}
          onUndo={() => {}}
          sounds={sounds}
          reducedMotion={reducedMotion}
          style={styles.stretch}
        />
        <Pressable
          accessibilityRole="button"
          onPress={() => setFuse((value) => value + 1)}
          style={styles.again}
        >
          <Text style={styles.white}>Send another</Text>
        </Pressable>
      </Tile>
      <Tile title="Goodbye tones" color="#CFE6EA" wide>
        <View style={styles.row}>
          {goodbyes.map((tone) => (
            <Option
              key={tone}
              label={tone}
              selected={tone === goodbye}
              onPress={() => setGoodbye(tone)}
            />
          ))}
          <Option label="Play goodbye" onPress={() => sounds.play("goodbye")} />
        </View>
        <View style={styles.row}>
          {small.map((cue) => (
            <Option key={cue} label={cue} onPress={() => sounds.play(cue)} />
          ))}
        </View>
      </Tile>
    </ScrollView>
  );
}

/** True for a moment after it is triggered. */
function useMoment(durationMs: number): [boolean, () => void] {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!count) return;
    const timer = setTimeout(() => setCount(0), durationMs);
    return () => clearTimeout(timer);
  }, [count, durationMs]);
  const trigger = useCallback(() => setCount((value) => value + 1), []);
  return [count > 0, trigger];
}

function Darkroom({ reducedMotion }: { reducedMotion?: boolean }) {
  const [seed, setSeed] = useState(0);
  const print = useMemo(() => samplePrint(seed), [seed]);
  return (
    <Tile
      title="Darkroom"
      color="#6D1216"
      light
      onPress={() => setSeed((value) => value + 1)}
    >
      <DarkroomImage
        key={seed}
        source={print}
        alt="Hills at sunset"
        durationMs={7_000}
        reducedMotion={reducedMotion}
        style={styles.print}
      />
    </Tile>
  );
}

function Composer({
  sounds,
  reducedMotion,
}: {
  sounds: ReturnType<typeof useInterfaceSounds>;
  reducedMotion?: boolean;
}) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [count, setCount] = useState(0);
  const words = answer.split(" ");
  useEffect(() => {
    if (!busy) return;
    const timer = setTimeout(
      () => {
        if (count >= words.length) setBusy(false);
        else setCount((shown) => shown + 1);
      },
      count ? 110 : 900,
    );
    return () => clearTimeout(timer);
  }, [busy, count, words.length]);
  return (
    <View style={styles.stretch}>
      <Text style={styles.answer}>
        {words.slice(0, count).join(" ") || "Send something, then stop it."}
      </Text>
      <PromptComposer
        value={value}
        onChangeText={setValue}
        status={busy ? "busy" : "ready"}
        onSend={() => {
          setValue("");
          setCount(0);
          setBusy(true);
        }}
        onStop={() => setBusy(false)}
        onSpeak={() => setValue("What should I do first?")}
        sounds={sounds}
        reducedMotion={reducedMotion}
      />
    </View>
  );
}

function Tile({
  title,
  color,
  light,
  wide,
  onPress,
  children,
}: {
  title: string;
  color: string;
  light?: boolean;
  wide?: boolean;
  onPress?: () => void;
  children: ReactNode;
}) {
  const surface: ViewStyle = { backgroundColor: color };
  return (
    <View style={[styles.tile, surface, wide && styles.wide]}>
      <Text style={[styles.title, light && styles.white]}>{title}</Text>
      <View style={styles.stage}>{children}</View>
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${title}: try it`}
          onPress={onPress}
          style={styles.try}
        >
          <Text style={light && styles.white}>
            {title === "Darkroom"
              ? "New print"
              : title === "Endless fold"
                ? "Hurry"
                : "Finish"}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wall: { flexDirection: "row", flexWrap: "wrap", paddingBottom: 40 },
  settings: {
    width: "100%",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    padding: 16,
  },
  full: { width: "100%" },
  start: {
    position: "absolute",
    bottom: 24,
    alignSelf: "center",
    minHeight: 56,
    paddingHorizontal: 26,
    justifyContent: "center",
    borderRadius: 28,
    backgroundColor: "#14151D",
  },
  startDark: { backgroundColor: "#F5F3EE" },
  startText: { color: "#FFFFFF", fontSize: 16, fontWeight: "600" },
  ink: { color: "#14151D" },
  tile: { width: "50%", minHeight: 250, padding: 16, gap: 8 },
  wide: { width: "100%" },
  title: { fontSize: 18, fontWeight: "700", color: "#14151D" },
  white: { color: "#F5F3EE" },
  stage: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  sizes: { flexDirection: "row", alignItems: "center", gap: 14 },
  try: { minHeight: 44, justifyContent: "center" },
  print: { width: "100%" },
  stretch: { alignSelf: "stretch" },
  answer: { minHeight: 72, marginBottom: 12, fontSize: 17, lineHeight: 24 },
  again: { minHeight: 44, justifyContent: "center" },
  row: { alignSelf: "stretch", flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
