import { useCallback, useEffect, useMemo, useState } from "react";
import {
  I18nManager,
  PixelRatio,
  StyleSheet,
  Text,
  View,
  type LayoutRectangle,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import Animated, {
  FadeIn,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { shouldReduceMotion, sirenEaseOut } from "../motion";
import { ApprovalTarget } from "../reply/approval-target";
import { useAnnouncement } from "../reply/use-announcement";
import { useApproval, type ApprovalProps } from "../reply/use-approval";
import { inkOn } from "../robot/draw";
import { RobotCanvas, type RobotButton } from "../robot/robot-canvas";
import type { RobotPhase, RobotRow, RobotScene } from "../robot/simulation";
import { useTextLines } from "../robot/use-text-lines";

export type RobotReplyPhase = RobotPhase;

export type RobotReplyStep = {
  id: string;
  label: string;
  /** Short result shown once the step is done, such as "38 places". */
  detail?: string;
  done?: boolean;
};

export type RobotReplyItem = { id: string; label: string; detail?: string };

export type RobotReplyProps = {
  /**
   * What the assistant is doing. Skip the phases you do not need; the robot
   * finds its own way between them.
   */
  phase: RobotReplyPhase;
  /** Tool calls, in order. The first step that is not done is active. */
  steps?: readonly RobotReplyStep[];
  /** The answer so far. Append to it as it streams. */
  text?: string;
  /** A list that belongs under the answer. The robot lights it row by row. */
  items?: readonly RobotReplyItem[];
  /** Shows a hold-to-approve button in the approval and complete phases. */
  approval?: ApprovalProps;
  labels?: { thinking?: string; working?: string };
  /** Color of the robot and of the filled button. */
  tint?: string;
  /** Solid color behind the reply. Decides how light and shadow look. */
  backgroundColor?: string;
  textColor?: string;
  /** 1 is 30 points tall. Lines of text grow to make room. */
  size?: number;
  /** Darkens the reply while the torch is on. */
  dim?: boolean;
  /** Distance to the screen edge, where the robot runs out of sight. */
  edgeInset?: number;
  /** Lines it walks before leaving the reader in peace. */
  walkLines?: number;
  /** Makes the robot balance when the device tilts. */
  tilt?: boolean;
  /** Stops the robot and the tilt sensor, and shows all content. */
  paused?: boolean;
  reducedMotion?: boolean;
  textStyle?: StyleProp<TextStyle>;
  style?: StyleProp<ViewStyle>;
};

const enter = FadeIn.duration(220).reduceMotion(ReduceMotion.System);
const stageHeight = 56;
const above = 44;
const below = 24;
/** Content appears by itself if the robot has not reached it by then. */
const patienceMs = 2_500;

export function RobotReply({
  phase,
  steps = nothing,
  text = "",
  items = nothing,
  approval,
  labels,
  tint = "#FF5B3D",
  backgroundColor = "#FFFFFF",
  textColor = "#15171A",
  size = 1,
  dim = true,
  edgeInset = 16,
  walkLines = 6,
  tilt = true,
  paused = false,
  reducedMotion,
  textStyle,
  style,
}: RobotReplyProps) {
  const systemReducedMotion = useReducedMotion();
  const reduce = shouldReduceMotion(reducedMotion, systemReducedMotion);
  const [box, setBox] = useState({ width: 0 });
  const [textBox, setTextBox] = useState<LayoutRectangle>();
  const [buttonBox, setButtonBox] = useState<LayoutRectangle>();
  const [rows, setRows] = useState<Record<string, RowLayout>>({});
  const measure = useCallback(
    (id: string, layout: RowLayout) =>
      setRows((current) => ({ ...current, [id]: layout })),
    [],
  );
  const { ref: textRef, onTextLayout, lines } = useTextLines(text);
  const control = useApproval(approval, buttonBox?.width ?? 0);
  const [revealed, setRevealed] = useState({ characters: 0, halfRows: 0 });
  const onReveal = useCallback(
    (characters: number, halfRows: number) =>
      setRevealed({ characters, halfRows }),
    [],
  );

  const atStage = phase === "thinking" || phase === "working";
  const answered = !atStage && phase !== "idle";
  const showList = answered && phase !== "answering" && items.length > 0;
  const settled = phase === "approval" || phase === "complete";
  const showButton = settled && !!approval;
  const firstOpen = steps.findIndex((step) => !step.done);
  const done = firstOpen < 0 ? steps.length : firstOpen;
  const approved = control.status !== "ready";
  const thinking = labels?.thinking ?? "Thinking";
  const working = labels?.working ?? "Working";
  const holdDurationMs = approval?.holdDurationMs ?? 1100;

  // Reading must never depend on an animation finishing.
  const key = `${phase}:${text.length}:${items.length}`;
  const [overdue, setOverdue] = useState<string>();
  useEffect(() => {
    if (!answered) return;
    const wait = patienceMs + (showList ? items.length * 1_600 : 0);
    const timer = setTimeout(() => setOverdue(key), wait);
    return () => clearTimeout(timer);
  }, [answered, items.length, key, showList]);
  const everything = reduce || paused || overdue === key;
  const shown = everything
    ? text.length
    : Math.min(text.length, revealed.characters);
  const lit = everything ? items.length * 2 : revealed.halfRows;

  const fontSize =
    (StyleSheet.flatten(textStyle)?.fontSize ?? 18) * PixelRatio.getFontScale();
  const scene = useMemo<RobotScene>(() => {
    // The robot thinks from the start of the line, whichever side that is.
    const start = (x: number, extent: number) =>
      I18nManager.isRTL ? box.width - x - extent : x;
    const toRow = (id: string): RobotRow | undefined => {
      const row = rows[id];
      if (!row) return undefined;
      const left = start(row.x, row.width);
      return {
        left,
        labelRight: left + row.labelWidth,
        right: left + row.width,
        y: row.y + row.height / 2,
      };
    };
    const measured = (list: readonly { id: string }[], prefix: string) => {
      const found: RobotRow[] = [];
      for (const { id } of list) {
        const row = toRow(prefix + id);
        if (!row) break;
        found.push(row);
      }
      return found;
    };
    return {
      phase: box.width > 0 ? phase : "idle",
      width: box.width,
      edge: edgeInset,
      size,
      reducedMotion: reduce,
      track: { left: 14, right: 124, floor: stageHeight / 2 + 15 * size },
      lines: textBox
        ? lines.map((line) => ({
            x: start(textBox.x + line.x, line.width),
            floor: textBox.y + line.y + line.height / 2 + fontSize * 0.41,
            width: line.width,
            start: line.start,
            length: line.length,
          }))
        : [],
      wordEnds: Array.from(
        text.matchAll(/\S+/g),
        (word) => word.index + word[0].length,
      ),
      walkLines,
      steps: phase === "working" ? measured(steps, "step:") : [],
      done,
      items: showList ? measured(items, "item:") : [],
      button: showButton && buttonBox ? buttonBox : undefined,
      approved,
      holdDurationMs,
    };
  }, [
    approved,
    box.width,
    buttonBox,
    done,
    edgeInset,
    fontSize,
    holdDurationMs,
    items,
    lines,
    phase,
    reduce,
    rows,
    showButton,
    showList,
    size,
    steps,
    text,
    textBox,
    walkLines,
  ]);

  useAnnouncement(
    phase === "thinking"
      ? thinking
      : phase === "working"
        ? (steps[done]?.label ?? working)
        : settled || phase === "listing"
          ? text
          : undefined,
  );

  const button = useSharedValue<RobotButton>({ progress: 0, dip: 0 });
  const fill = useAnimatedStyle(() => ({
    width: `${button.get().progress * 100}%`,
  }));
  const dip = useAnimatedStyle(() => ({
    transform: [{ translateY: button.get().dip }],
  }));
  const entering = reduce ? undefined : enter;
  const color = { color: textColor };
  // Fades out inside the canvas, and never reaches past the reply's content.
  const dimArea = useMemo(() => {
    if (!dim) return null;
    const used = phase === "working" ? steps : items;
    const prefix = phase === "working" ? "step:" : "item:";
    const bottom = used.reduce((lowest, { id }) => {
      const row = rows[prefix + id];
      return row ? Math.max(lowest, row.y + row.height) : lowest;
    }, 0);
    return {
      x: 22 - edgeInset,
      y: 0,
      width: Math.max(0, box.width + edgeInset * 2 - 44),
      height: bottom,
    };
  }, [box.width, dim, edgeInset, items, phase, rows, steps]);

  return (
    <View
      style={style}
      onLayout={({ nativeEvent: { layout } }) =>
        setBox({ width: layout.width })
      }
    >
      {atStage ? (
        <Animated.View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={phase === "thinking" ? thinking : working}
          accessibilityState={{ busy: true }}
          entering={entering}
          style={styles.stage}
        >
          <Text style={[styles.note, color]}>
            {phase === "thinking" ? thinking : working}
          </Text>
        </Animated.View>
      ) : null}
      {phase === "working"
        ? steps.map((step, index) => (
            <Row
              key={step.id}
              id={`step:${step.id}`}
              label={step.label}
              detail={step.done ? step.detail : undefined}
              labelOpacity={index === done ? 1 : index > done ? 0.6 : 0.8}
              detailOpacity={0.66}
              strong={index === done}
              busy={index === done}
              color={textColor}
              onMeasure={measure}
            />
          ))
        : null}
      {answered ? (
        <Text
          ref={textRef}
          selectable
          onLayout={({ nativeEvent }) => setTextBox(nativeEvent.layout)}
          onTextLayout={onTextLayout}
          style={[
            styles.text,
            { lineHeight: Math.max(28, 8 + 30 * size) },
            color,
            textStyle,
          ]}
        >
          {text.slice(0, shown)}
          {shown < text.length ? (
            <Text style={styles.unseen}>{text.slice(shown)}</Text>
          ) : null}
        </Text>
      ) : null}
      {showList
        ? items.map((item, index) => (
            <Row
              key={item.id}
              id={`item:${item.id}`}
              label={`${index + 1}. ${item.label}`}
              detail={item.detail}
              labelOpacity={lit > index * 2 ? 1 : 0}
              detailOpacity={lit > index * 2 + 1 ? 0.66 : 0}
              strong
              color={textColor}
              onMeasure={measure}
            />
          ))
        : null}
      {showButton ? (
        <Animated.View
          entering={entering}
          onLayout={({ nativeEvent }) => setButtonBox(nativeEvent.layout)}
          style={{ marginTop: 14 + 30 * size }}
        >
          <Animated.View style={dip}>
            <ApprovalTarget
              approval={control}
              disabled={approval.disabled}
              textColor={textColor}
            >
              <View style={styles.well}>
                <Text style={[styles.buttonLabel, color]}>{control.text}</Text>
                <Animated.View
                  style={[styles.fill, { backgroundColor: tint }, fill]}
                >
                  <View style={[styles.over, { width: buttonBox?.width }]}>
                    <Text style={[styles.buttonLabel, { color: inkOn(tint) }]}>
                      {control.text}
                    </Text>
                  </View>
                </Animated.View>
              </View>
            </ApprovalTarget>
          </Animated.View>
        </Animated.View>
      ) : null}
      {box.width > 0 && phase !== "idle" ? (
        <RobotCanvas
          scene={scene}
          originX={edgeInset}
          originY={above}
          tint={tint}
          backgroundColor={backgroundColor}
          dim={dimArea}
          tilt={tilt}
          paused={paused}
          held={control.held}
          button={button}
          onReveal={onReveal}
          onFilled={control.approve}
          style={{
            top: -above,
            bottom: -below,
            left: -edgeInset,
            right: -edgeInset,
          }}
        />
      ) : null}
    </View>
  );
}

type RowLayout = LayoutRectangle & { labelWidth: number };

function Row({
  id,
  label,
  detail,
  labelOpacity,
  detailOpacity,
  strong,
  busy,
  color,
  onMeasure,
}: {
  id: string;
  label: string;
  detail?: string;
  labelOpacity: number;
  detailOpacity: number;
  strong: boolean;
  busy?: boolean;
  color: string;
  onMeasure: (id: string, layout: RowLayout) => void;
}) {
  const [row, setRow] = useState<LayoutRectangle>();
  const [labelWidth, setLabelWidth] = useState(0);
  useEffect(() => {
    if (row && labelWidth > 0) onMeasure(id, { ...row, labelWidth });
  }, [id, labelWidth, onMeasure, row]);
  return (
    <View
      accessible
      accessibilityLabel={[label, detail].filter(Boolean).join(", ")}
      accessibilityState={busy ? { busy } : undefined}
      onLayout={({ nativeEvent }) => setRow(nativeEvent.layout)}
      style={styles.row}
    >
      <Fade opacity={labelOpacity} style={styles.label}>
        <Text
          onLayout={({ nativeEvent }) =>
            setLabelWidth(nativeEvent.layout.width)
          }
          style={[styles.rowText, strong && styles.strong, { color }]}
        >
          {label}
        </Text>
      </Fade>
      {detail ? (
        <Fade opacity={detailOpacity}>
          <Text style={[styles.detail, { color }]}>{detail}</Text>
        </Fade>
      ) : null}
    </View>
  );
}

function Fade({
  opacity,
  style,
  children,
}: {
  opacity: number;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  const value = useSharedValue(opacity);
  useEffect(() => {
    value.set(withTiming(opacity, { duration: 200, easing: sirenEaseOut }));
  }, [opacity, value]);
  const animated = useAnimatedStyle(() => ({ opacity: value.get() }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

const nothing: readonly never[] = [];

const styles = StyleSheet.create({
  stage: {
    height: stageHeight,
    justifyContent: "center",
    paddingStart: 172,
  },
  note: { fontSize: 14, opacity: 0.66 },
  text: { fontSize: 18 },
  unseen: { color: "transparent" },
  row: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  label: { flexShrink: 1, alignItems: "flex-start" },
  rowText: { fontSize: 16 },
  strong: { fontWeight: "600" },
  detail: { fontSize: 14 },
  well: {
    ...StyleSheet.absoluteFill,
    borderRadius: 32,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  fill: {
    position: "absolute",
    top: 0,
    bottom: 0,
    start: 0,
    overflow: "hidden",
  },
  over: { flex: 1, alignItems: "center", justifyContent: "center" },
  buttonLabel: {
    paddingHorizontal: 20,
    fontSize: 17,
    fontWeight: "600",
    textAlign: "center",
  },
});
