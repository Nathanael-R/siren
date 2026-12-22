import { useMemo, useState } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { ApprovalTarget } from "../liquid/approval-target";
import {
  LiquidCanvas,
  liquidDefaults,
  liquidLabelFont,
  type LiquidLabel,
  type LiquidStyleProps,
} from "../liquid/liquid-canvas";
import type { LiquidScene } from "../liquid/simulation";
import { useApproval, type ApprovalProps } from "../liquid/use-approval";
import { shouldReduceMotion } from "../motion";

export type HoldToApproveProps = ApprovalProps &
  LiquidStyleProps & {
    /** Skia font for the label. Defaults to the system font. */
    font?: LiquidLabel["font"];
    style?: StyleProp<ViewStyle>;
  };

/** Room around the button for splashes and its shadow. */
const outset = 44;

export function HoldToApprove({
  tint = liquidDefaults.tint,
  clarity = liquidDefaults.clarity,
  thickness = liquidDefaults.thickness,
  backgroundColor = liquidDefaults.backgroundColor,
  textColor = liquidDefaults.textColor,
  tilt = true,
  paused = false,
  reducedMotion,
  font,
  style,
  holdDurationMs = 1100,
  disabled = false,
  ...approvalProps
}: HoldToApproveProps) {
  const systemReducedMotion = useReducedMotion();
  const reduce = shouldReduceMotion(reducedMotion, systemReducedMotion);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const approval = useApproval({ ...approvalProps, disabled }, size.width);
  const labelFont = useMemo(() => font ?? liquidLabelFont(), [font]);
  const approved = approval.status !== "ready";
  const scene = useMemo<LiquidScene>(
    () => ({
      phase: size.width > 0 ? "approval" : "idle",
      energy: 0.5,
      thickness,
      reducedMotion: reduce,
      button: { x: outset, y: outset, ...size },
      approved,
      holdDurationMs,
    }),
    [approved, holdDurationMs, reduce, size, thickness],
  );
  return (
    <View style={style}>
      <ApprovalTarget
        approval={approval}
        disabled={disabled}
        textColor={textColor}
        onLayout={({ nativeEvent: { layout } }) =>
          setSize({ width: layout.width, height: layout.height })
        }
      />
      {size.width > 0 ? (
        <LiquidCanvas
          scene={scene}
          tint={tint}
          clarity={clarity}
          backgroundColor={backgroundColor}
          textColor={textColor}
          tilt={tilt}
          paused={paused}
          held={approval.held}
          touch={approval.touch}
          onFilled={approval.approve}
          label={{ text: approval.text, font: labelFont }}
          style={styles.canvas}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  canvas: { top: -outset, right: -outset, bottom: -outset, left: -outset },
});
