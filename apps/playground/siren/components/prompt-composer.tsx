import {
  Canvas,
  Path,
  RoundedRect,
  Skia,
  SweepGradient,
  vec,
} from "@shopify/react-native-skia";
import { useEffect, useMemo, useState } from "react";
import {
  Platform,
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useClock } from "../light/use-clock";
import { shouldReduceMotion, sirenEaseOut, sirenStateSpring } from "../motion";
import type { SoundPlayer } from "../sounds/cues";
import { MotionPressable } from "./motion-pressable";

export type PromptComposerProps = {
  value: string;
  onChangeText: (value: string) => void;
  /** `busy` while the assistant answers. The button then stops it. */
  status?: "ready" | "busy";
  onSend: (value: string) => void;
  onStop: () => void;
  /** Leave this out if there is no voice input. */
  onSpeak?: () => void;
  placeholder?: string;
  labels?: { send?: string; stop?: string; speak?: string };
  /** From `useInterfaceSounds`. */
  sounds?: SoundPlayer;
  /** Colors that flow around the edge while busy. The first closes the loop. */
  colors?: readonly string[];
  backgroundColor?: string;
  textColor?: string;
  stopColor?: string;
  maxLines?: number;
  reducedMotion?: boolean;
  style?: StyleProp<ViewStyle>;
};

const flow = [
  "#FFC35A",
  "#FF7A59",
  "#FFD9C2",
  "#8FC4FF",
  "#7FE0D8",
  "#FFF2CF",
] as const;
const rim = 4;
/** Browsers start a multiline field at two lines. */
const webInput = Platform.OS === "web" ? { rows: 1 } : undefined;
const icons = {
  speak:
    "M12 4a3 3 0 0 1 3 3v3.5a3 3 0 0 1-6 0V7a3 3 0 0 1 3-3M6 11a6 6 0 0 0 12 0M12 17v3",
  send: "M12 19V5M6 11l6-6 6 6",
  stop: "M9 9h6v6H9z",
};
type Action = keyof typeof icons;

export function PromptComposer({
  value,
  onChangeText,
  status = "ready",
  onSend,
  onStop,
  onSpeak,
  placeholder = "Ask anything",
  labels,
  sounds,
  colors = flow,
  backgroundColor = "#FFFDF8",
  textColor = "#14151D",
  stopColor = "#D93A40",
  maxLines = 5,
  reducedMotion,
  style,
}: PromptComposerProps) {
  const systemReducedMotion = useReducedMotion();
  const reduce = shouldReduceMotion(reducedMotion, systemReducedMotion);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const busy = status === "busy";
  const text = value.trim();
  const action: Action = busy ? "stop" : text || !onSpeak ? "send" : "speak";
  const label = { speak: "Speak", send: "Send", stop: "Stop", ...labels }[
    action
  ];
  const faded = useMemo(() => {
    const [red = 0, green = 0, blue = 0] = Array.from(
      Skia.Color(textColor),
      (channel) => Math.round(channel * 255),
    );
    return `rgba(${red}, ${green}, ${blue}, 0.62)`;
  }, [textColor]);
  const act = () => {
    if (action === "stop") {
      sounds?.play("stop");
      onStop();
    } else if (action === "send") {
      sounds?.play("send");
      onSend(text);
    } else {
      sounds?.play("unmute");
      onSpeak?.();
    }
  };

  const stopping = useSharedValue(busy ? 1 : 0);
  useEffect(() => {
    stopping.set(
      reduce
        ? withTiming(busy ? 1 : 0, { duration: 120, easing: sirenEaseOut })
        : withSpring(busy ? 1 : 0, sirenStateSpring),
    );
  }, [busy, reduce, stopping]);
  const shape = useAnimatedStyle(() => ({
    borderRadius: 26 - 9 * stopping.get(),
    backgroundColor: interpolateColor(
      stopping.get(),
      [0, 1],
      [textColor, stopColor],
    ),
  }));

  const clock = useClock(busy && !reduce, 1.85);
  const middle = vec(size.width / 2 + rim, size.height / 2 + rim);
  const turn = useDerivedValue(() => [{ rotate: clock.get() }]);
  const glow = useDerivedValue(() => Math.min(1, Math.max(0, stopping.get())));
  const loop = useMemo(() => [...colors, colors[0] ?? "#FFC35A"], [colors]);
  return (
    <View
      onLayout={({ nativeEvent: { layout } }) =>
        setSize({ width: layout.width, height: layout.height })
      }
      style={style}
    >
      <View pointerEvents="none" style={{ position: "absolute", inset: -rim }}>
        <Canvas style={styles.canvas}>
          <RoundedRect
            x={0}
            y={0}
            width={size.width + rim * 2}
            height={size.height + rim * 2}
            r={32 + rim}
            opacity={glow}
          >
            <SweepGradient
              c={middle}
              colors={loop}
              origin={middle}
              transform={turn}
            />
          </RoundedRect>
        </Canvas>
      </View>
      <View style={[styles.field, { backgroundColor }]}>
        <TextInput
          accessibilityLabel={placeholder}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={faded}
          {...webInput}
          multiline
          style={[
            styles.input,
            { color: textColor, maxHeight: 24 * maxLines + 24 },
          ]}
        />
        <MotionPressable
          accessibilityLabel={label}
          disabled={action === "send" && !text}
          onPress={act}
          pressedScale={0.9}
          reducedMotion={reduce}
        >
          <Animated.View style={[styles.button, shape]}>
            <Icon action={action} color={backgroundColor} reduce={reduce} />
          </Animated.View>
        </MotionPressable>
      </View>
    </View>
  );
}

function Icon({
  action,
  color,
  reduce,
}: {
  action: Action;
  color: string;
  reduce: boolean;
}) {
  const path = useMemo(
    () => Skia.Path.MakeFromSVGString(icons[action]),
    [action],
  );
  const arrival = useSharedValue(1);
  useEffect(() => {
    if (reduce) return;
    arrival.set(0.5);
    arrival.set(withSpring(1, { duration: 320, dampingRatio: 0.7 }));
  }, [action, arrival, reduce]);
  const grow = useAnimatedStyle(() => ({
    transform: [{ scale: arrival.get() }],
  }));
  return (
    <Animated.View pointerEvents="none" style={grow}>
      <Canvas style={styles.icon}>
        {path ? (
          <Path
            path={path}
            color={color}
            style="stroke"
            strokeWidth={2.3}
            strokeCap="round"
            strokeJoin="round"
          />
        ) : null}
        {path && action === "stop" ? <Path path={path} color={color} /> : null}
      </Canvas>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  canvas: { flex: 1 },
  field: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    paddingStart: 22,
    paddingEnd: 6,
    paddingVertical: 6,
    borderRadius: 32,
  },
  input: {
    flex: 1,
    minHeight: 52,
    paddingVertical: 14,
    fontSize: 17,
    lineHeight: 24,
  },
  button: {
    width: 52,
    height: 52,
    alignItems: "center",
    justifyContent: "center",
  },
  icon: { width: 24, height: 24 },
});
