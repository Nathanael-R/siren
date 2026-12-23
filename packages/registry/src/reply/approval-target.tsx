import type { ReactNode } from "react";
import {
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { GestureDetector } from "react-native-gesture-handler";
import type { useApproval } from "./use-approval";

/** The touchable approve button. Its caller draws the fill and the label. */
export function ApprovalTarget({
  approval,
  disabled = false,
  textColor,
  onLayout,
  style,
  children,
}: {
  approval: ReturnType<typeof useApproval>;
  disabled?: boolean;
  textColor: string;
  onLayout?: (event: LayoutChangeEvent) => void;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const { status, text, gesture, approve } = approval;
  return (
    // The gesture wrapper has no layout of its own on web, so measure outside.
    <View onLayout={onLayout} style={style}>
      <GestureDetector gesture={gesture}>
        <View
          accessible
          accessibilityRole="button"
          accessibilityLabel={text}
          accessibilityHint={
            status === "ready" ? "Press and hold to approve" : undefined
          }
          accessibilityState={{
            disabled: disabled || status !== "ready",
            busy: status === "pending",
            selected: status === "approved",
          }}
          // Screen readers and switches approve with one deliberate activation.
          accessibilityActions={
            status === "ready" && !disabled ? [{ name: "activate" }] : []
          }
          onAccessibilityAction={() => void approve()}
          style={[styles.button, disabled && styles.disabled]}
        >
          {children}
          <View style={[styles.outline, { borderColor: textColor }]} />
        </View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  button: { height: 64 },
  outline: {
    ...StyleSheet.absoluteFill,
    borderRadius: 32,
    borderWidth: 1.5,
    opacity: 0.26,
  },
  disabled: { opacity: 0.5 },
});
