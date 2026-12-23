import { useEffect, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { shouldReduceMotion } from "../motion";
import type { SoundPlayer } from "../sounds/cues";

export type Source = {
  id: string;
  title: string;
  /** Where it comes from, such as a domain. */
  origin?: string;
};

export type SourceFanProps = {
  /** The first five are shown as cards. */
  sources: readonly Source[];
  /** Called when someone opens the source they picked. */
  onOpen: (source: Source) => void;
  /** From `useInterfaceSounds`. */
  sounds?: SoundPlayer;
  colors?: readonly string[];
  cardColor?: string;
  textColor?: string;
  labels?: {
    /** Names the closed stack. */
    stack?: (count: number) => string;
    open?: string;
    close?: string;
  };
  reducedMotion?: boolean;
  style?: StyleProp<ViewStyle>;
};

const swatches = ["#FFD451", "#A9CAFF", "#BFE8D6", "#FF9A7D", "#D9CCFF"];
const visible = 5;

export function SourceFan({
  sources,
  onOpen,
  sounds,
  colors = swatches,
  cardColor = "#FFFDF8",
  textColor = "#14151D",
  labels,
  reducedMotion,
  style,
}: SourceFanProps) {
  const systemReducedMotion = useReducedMotion();
  const reduce = shouldReduceMotion(reducedMotion, systemReducedMotion);
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string>();
  const [width, setWidth] = useState(300);
  const cards = sources.slice(0, visible);
  const chosen = open ? cards.find(({ id }) => id === picked) : undefined;
  const name =
    labels?.stack?.(sources.length) ??
    `${sources.length} ${sources.length === 1 ? "source" : "sources"}`;
  const press = (id: string) => {
    sounds?.play("card");
    if (!open) setOpen(true);
    else setPicked(picked === id ? undefined : id);
  };
  const close = () => {
    sounds?.play("card");
    setOpen(false);
    setPicked(undefined);
  };
  return (
    <View
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      style={style}
    >
      <View
        accessible={!open}
        accessibilityRole={open ? undefined : "button"}
        accessibilityLabel={open ? undefined : name}
        accessibilityState={open ? undefined : { expanded: false }}
        accessibilityActions={open ? undefined : [{ name: "activate" }]}
        onAccessibilityAction={() => press("")}
        style={styles.table}
      >
        {cards.map((source, index) => (
          <Card
            key={source.id}
            source={source}
            place={index - (cards.length - 1) / 2}
            order={index}
            last={cards.length - 1}
            open={open}
            picked={open && picked === source.id}
            spread={Math.min(1, width / 300)}
            swatch={colors[index % colors.length] ?? "#FFD451"}
            cardColor={cardColor}
            textColor={textColor}
            reduce={reduce}
            onPress={() => press(source.id)}
          />
        ))}
      </View>
      <View style={styles.foot}>
        <Text numberOfLines={2} style={[styles.title, { color: textColor }]}>
          {chosen
            ? [chosen.title, chosen.origin].filter(Boolean).join("\n")
            : name}
        </Text>
        {chosen ? (
          <Action
            label={labels?.open ?? "Open"}
            color={textColor}
            onPress={() => onOpen(chosen)}
          />
        ) : null}
        {open ? (
          <Action
            label={labels?.close ?? "Close"}
            color={textColor}
            onPress={close}
          />
        ) : null}
      </View>
    </View>
  );
}

function Card({
  source,
  place,
  order,
  last,
  open,
  picked,
  spread,
  swatch,
  cardColor,
  textColor,
  reduce,
  onPress,
}: {
  source: Source;
  place: number;
  order: number;
  last: number;
  open: boolean;
  picked: boolean;
  spread: number;
  swatch: string;
  cardColor: string;
  textColor: string;
  reduce: boolean;
  onPress: () => void;
}) {
  const fan = useSharedValue(open ? 1 : 0);
  const lift = useSharedValue(picked ? 1 : 0);
  useEffect(() => {
    const wait = reduce ? 0 : open ? order * 28 : (last - order) * 18;
    fan.set(
      withDelay(
        wait,
        reduce
          ? withTiming(open ? 1 : 0, { duration: 160 })
          : withSpring(open ? 1 : 0, { duration: 520, dampingRatio: 0.62 }),
      ),
    );
  }, [fan, last, open, order, reduce]);
  useEffect(() => {
    lift.set(
      reduce
        ? withTiming(picked ? 1 : 0, { duration: 120 })
        : withSpring(picked ? 1 : 0, { duration: 380, dampingRatio: 0.6 }),
    );
  }, [lift, picked, reduce]);
  const moved = useAnimatedStyle(() => {
    const amount = fan.get();
    const mix = (from: number, to: number) => from + (to - from) * amount;
    const turn = mix(place * 2.2, place * 13 * spread);
    // Cards turn around a point below them, the way a hand holds them.
    const swing = (turn * Math.PI) / 180;
    return {
      transform: [
        {
          translateX:
            mix(place * 2.5, place * 15 * spread) + Math.sin(swing) * 140,
        },
        {
          translateY:
            mix(-place * 1.5, 0) +
            (1 - Math.cos(swing)) * 140 -
            lift.get() * 34,
        },
        { rotate: `${turn}deg` },
        { scale: mix(1, 0.92) + lift.get() * 0.18 },
      ],
    };
  });
  return (
    <Animated.View style={[styles.place, moved, picked && styles.front]}>
      <Pressable
        accessible={open}
        accessibilityRole="button"
        accessibilityLabel={[source.title, source.origin]
          .filter(Boolean)
          .join(", ")}
        accessibilityState={{ selected: picked }}
        onPress={onPress}
        style={[styles.card, { backgroundColor: cardColor }]}
      >
        <View style={[styles.mark, { backgroundColor: swatch }]}>
          <Text style={styles.letter}>
            {(source.origin ?? source.title).trim().charAt(0).toUpperCase()}
          </Text>
        </View>
        <Text
          numberOfLines={3}
          style={[styles.cardTitle, { color: textColor }]}
        >
          {source.title}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

function Action({
  label,
  color,
  onPress,
}: {
  label: string;
  color: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        { borderColor: color },
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.actionText, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  table: { height: 210, alignItems: "center", justifyContent: "center" },
  place: { position: "absolute" },
  front: { zIndex: 1 },
  card: {
    width: 104,
    height: 140,
    padding: 12,
    justifyContent: "space-between",
    borderRadius: 14,
    boxShadow: "0 8px 18px rgba(20, 21, 29, 0.16)",
  },
  mark: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
  },
  letter: { color: "#14151D", fontSize: 22, fontWeight: "700" },
  cardTitle: { fontSize: 13, lineHeight: 16, fontWeight: "500" },
  foot: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  title: { flex: 1, fontSize: 15, lineHeight: 20 },
  action: {
    minHeight: 44,
    paddingHorizontal: 16,
    justifyContent: "center",
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
  },
  actionText: { fontSize: 15, fontWeight: "600" },
  pressed: { opacity: 0.6 },
});
