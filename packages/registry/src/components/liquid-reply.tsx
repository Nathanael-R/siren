import { useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  I18nManager,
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
  useReducedMotion,
} from "react-native-reanimated";
import { ApprovalTarget } from "../liquid/approval-target";
import {
  LiquidCanvas,
  liquidDefaults,
  liquidLabelFont,
  type LiquidLabel,
  type LiquidStyleProps,
} from "../liquid/liquid-canvas";
import type { LiquidPhase, LiquidScene } from "../liquid/simulation";
import { useApproval, type ApprovalProps } from "../liquid/use-approval";
import { useTextEnd } from "../liquid/use-text-end";
import { shouldReduceMotion } from "../motion";

export type LiquidReplyPhase = LiquidPhase;

export type LiquidReplyStep = {
  id: string;
  label: string;
  /** Short result shown once the step is done, such as "38 places". */
  detail?: string;
  done?: boolean;
};

export type LiquidReplyProps = LiquidStyleProps & {
  /**
   * What the assistant is doing. Move through the phases in any order and skip
   * the ones you do not need; the same liquid carries over.
   */
  phase: LiquidReplyPhase;
  /** How hard the model is working, from 0 to 1. */
  energy?: number;
  /** Tool calls, in order. The first step that is not done is active. */
  steps?: readonly LiquidReplyStep[];
  /** The answer so far. Append to it as it streams. */
  text?: string;
  /** Shows a hold-to-approve button in the approval and complete phases. */
  approval?: ApprovalProps;
  labels?: {
    thinking?: string;
    /** Shown above the answer when there were steps. */
    summary?: string;
  };
  /** Skia font for the approval label. Defaults to the system font. */
  font?: LiquidLabel["font"];
  textStyle?: StyleProp<TextStyle>;
  style?: StyleProp<ViewStyle>;
};

/** Room above the reply for the first drop and for splashes. */
const above = 24;
/** Room beside the reply for shadows. */
const side = 16;
const waveLength = 150;
const enter = FadeIn.duration(260).reduceMotion(ReduceMotion.System);

export function LiquidReply({
  phase,
  energy = 0.55,
  steps = noSteps,
  text = "",
  approval,
  labels,
  tint = liquidDefaults.tint,
  clarity = liquidDefaults.clarity,
  thickness = liquidDefaults.thickness,
  backgroundColor = liquidDefaults.backgroundColor,
  textColor = liquidDefaults.textColor,
  tilt = true,
  paused = false,
  reducedMotion,
  font,
  textStyle,
  style,
}: LiquidReplyProps) {
  const systemReducedMotion = useReducedMotion();
  const reduce = shouldReduceMotion(reducedMotion, systemReducedMotion);
  const [width, setWidth] = useState(0);
  const [rows, setRows] = useState<Record<string, LayoutRectangle>>({});
  const [textBox, setTextBox] = useState<LayoutRectangle>();
  const [buttonBox, setButtonBox] = useState<LayoutRectangle>();
  const { ref: textRef, onTextLayout, end } = useTextEnd(text);
  const control = useApproval(approval, buttonBox?.width ?? 0);
  const labelFont = useMemo(() => font ?? liquidLabelFont(), [font]);

  const answered =
    phase === "answering" || phase === "approval" || phase === "complete";
  const settled = phase === "approval" || phase === "complete";
  const showButton = settled && !!approval;
  const firstOpen = steps.findIndex((step) => !step.done);
  const done = firstOpen < 0 ? steps.length : firstOpen;
  const activeLabel = steps[done]?.label;
  const thinking = labels?.thinking ?? "Thinking";
  const approved = control.status !== "ready";
  const holdDurationMs = approval?.holdDurationMs ?? 1100;

  const scene = useMemo<LiquidScene>(() => {
    const rtl = I18nManager.isRTL;
    const start = (inset: number) => side + (rtl ? width - inset : inset);
    const centers = steps.map((step) => {
      const row = rows[step.id];
      return row ? above + row.y + row.height / 2 : -1;
    });
    const measured = centers.every((center) => center >= 0);
    const line =
      end && textBox
        ? {
            x: side + textBox.x + end.x,
            y: above + textBox.y + end.y,
            line: end.line,
          }
        : textBox
          ? { x: start(0), y: above + textBox.y + 14, line: 0 }
          : undefined;
    const forward = rtl ? -1 : 1;
    const endsWithStop = /\.\s*$/.test(text);
    return {
      phase: width > 0 ? phase : "idle",
      energy,
      thickness,
      reducedMotion: reduce,
      approved,
      holdDurationMs,
      source: { x: start(60), y: 6 },
      wave: {
        x: side + (rtl ? width - waveLength - 4 : 4),
        y: above + 26,
        width: waveLength,
      },
      steps:
        steps.length > 0 && measured
          ? { x: start(14), centers, done }
          : undefined,
      cursor: line && { ...line, x: line.x + 12 * forward },
      // Rest on the final full stop, or just after text that has none.
      stop:
        settled && end && line
          ? { x: line.x + (endsWithStop ? -2.5 : 4) * forward, y: line.y + 4 }
          : undefined,
      button:
        showButton && buttonBox
          ? {
              x: side + buttonBox.x,
              y: above + buttonBox.y,
              width: buttonBox.width,
              height: buttonBox.height,
            }
          : undefined,
    };
  }, [
    approved,
    buttonBox,
    done,
    end,
    energy,
    holdDurationMs,
    phase,
    reduce,
    rows,
    settled,
    showButton,
    steps,
    text,
    textBox,
    thickness,
    width,
  ]);

  // Announce meaningful changes once, never every streamed word.
  const latestText = useRef(text);
  useEffect(() => {
    latestText.current = text;
  });
  useEffect(() => {
    const message =
      phase === "thinking"
        ? thinking
        : phase === "working"
          ? activeLabel
          : settled
            ? latestText.current
            : undefined;
    if (message) AccessibilityInfo.announceForAccessibility(message);
    // Approval and completion follow one another; the text is announced once.
  }, [activeLabel, phase === "thinking", phase === "working", settled]); // eslint-disable-line react-hooks/exhaustive-deps

  const entering = reduce ? undefined : enter;
  return (
    <View
      style={style}
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
    >
      {phase === "thinking" ? (
        <Animated.View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={thinking}
          accessibilityState={{ busy: true }}
          entering={entering}
          style={styles.thinking}
        >
          <Text style={[styles.note, { color: textColor }]}>{thinking}</Text>
        </Animated.View>
      ) : null}
      {phase === "working"
        ? steps.map((step, index) => (
            <Animated.View
              key={step.id}
              accessible
              accessibilityLabel={[step.label, step.done ? step.detail : ""]
                .filter(Boolean)
                .join(", ")}
              accessibilityState={{
                busy: index === done,
                checked: !!step.done,
              }}
              entering={entering}
              onLayout={({ nativeEvent: { layout } }) =>
                setRows((current) => ({ ...current, [step.id]: layout }))
              }
              style={styles.step}
            >
              <Text
                style={[
                  styles.stepLabel,
                  { color: textColor },
                  index === done
                    ? styles.active
                    : index > done
                      ? styles.waiting
                      : null,
                ]}
              >
                {step.label}
              </Text>
              {step.done && step.detail ? (
                <Text style={[styles.note, { color: textColor }]}>
                  {step.detail}
                </Text>
              ) : null}
            </Animated.View>
          ))
        : null}
      {answered && steps.length > 0 ? (
        <Animated.View entering={entering} style={styles.summary}>
          <Text style={[styles.note, { color: textColor }]}>
            {labels?.summary ??
              `${steps.length} ${steps.length === 1 ? "step" : "steps"} completed`}
          </Text>
        </Animated.View>
      ) : null}
      {answered ? (
        <Text
          ref={textRef}
          selectable
          onLayout={({ nativeEvent }) => setTextBox(nativeEvent.layout)}
          onTextLayout={onTextLayout}
          style={[styles.text, { color: textColor }, textStyle]}
        >
          {text}
        </Text>
      ) : null}
      {showButton ? (
        <ApprovalTarget
          approval={control}
          disabled={approval.disabled}
          textColor={textColor}
          onLayout={({ nativeEvent }) => setButtonBox(nativeEvent.layout)}
          style={styles.button}
        />
      ) : null}
      {width > 0 && phase !== "idle" ? (
        <LiquidCanvas
          scene={scene}
          tint={tint}
          clarity={clarity}
          backgroundColor={backgroundColor}
          textColor={textColor}
          tilt={tilt}
          paused={paused}
          held={control.held}
          touch={control.touch}
          onFilled={control.approve}
          label={
            showButton ? { text: control.text, font: labelFont } : undefined
          }
          style={styles.canvas}
        />
      ) : null}
    </View>
  );
}

const noSteps: readonly LiquidReplyStep[] = [];

const styles = StyleSheet.create({
  thinking: {
    minHeight: 52,
    justifyContent: "center",
    paddingStart: waveLength + 22,
  },
  note: { fontSize: 14, opacity: 0.66 },
  step: {
    minHeight: 46,
    paddingStart: 34,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  stepLabel: { flexShrink: 1, fontSize: 16, opacity: 0.8 },
  active: { fontWeight: "600", opacity: 1 },
  waiting: { opacity: 0.6 },
  summary: { marginBottom: 8 },
  text: { minHeight: 28, fontSize: 18, lineHeight: 28 },
  button: { marginTop: 26 },
  canvas: { top: -above, right: -side, bottom: -24, left: -side },
});
