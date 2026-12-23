import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo } from "react-native";
import { Gesture } from "react-native-gesture-handler";
import { runOnJS, useSharedValue } from "react-native-reanimated";

export type ApprovalStatus = "ready" | "pending" | "approved";

export type ApprovalProps = {
  label: string;
  /** Shown while `onApprove` is pending. Defaults to `label`. */
  pendingLabel?: string;
  /** Defaults to `label`. */
  approvedLabel?: string;
  /**
   * Called once when a hold completes. Return a promise to keep the button
   * full until it settles. If it rejects, the button empties again.
   */
  onApprove: () => void | Promise<void>;
  onError?: (error: unknown) => void;
  /** Overrides the internal state, for example to restore a past approval. */
  approved?: boolean;
  disabled?: boolean;
  holdDurationMs?: number;
};

const beginHaptic = () =>
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft);
const doneHaptic = () =>
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

export function useApproval(
  props: ApprovalProps | undefined,
  buttonWidth: number,
) {
  const [settled, setSettled] = useState<ApprovalStatus>("ready");
  const status: ApprovalStatus =
    props?.approved === undefined
      ? settled
      : props.approved
        ? "approved"
        : settled === "approved"
          ? "ready"
          : settled;
  const enabled = !!props && !props.disabled && status === "ready";
  const latest = useRef({ props, enabled });
  useEffect(() => {
    latest.current = { props, enabled };
  });

  const approve = useCallback(async () => {
    const { props: current, enabled: ready } = latest.current;
    if (!current || !ready) return;
    latest.current = { props: current, enabled: false };
    setSettled("pending");
    doneHaptic();
    try {
      await current.onApprove();
      setSettled("approved");
      AccessibilityInfo.announceForAccessibility(
        current.approvedLabel ?? current.label,
      );
    } catch (error) {
      setSettled("ready");
      if (!current.onError) throw error;
      current.onError(error);
    }
  }, []);

  const held = useSharedValue(false);
  const touch = useSharedValue(0.5);
  const gesture = useMemo(() => {
    const width = Math.max(1, buttonWidth);
    return (
      Gesture.Pan()
        .enabled(enabled)
        // Filling starts on touch, but a quick swipe can still scroll the page.
        .activateAfterLongPress(180)
        .shouldCancelWhenOutside(false)
        .onBegin(({ x }) => {
          touch.set(Math.min(1, Math.max(0, x / width)));
          held.set(true);
          runOnJS(beginHaptic)();
        })
        .onUpdate(({ x }) => {
          touch.set(Math.min(1, Math.max(0, x / width)));
        })
        .onFinalize(() => {
          held.set(false);
        })
    );
  }, [buttonWidth, enabled, held, touch]);

  const text = !props
    ? ""
    : status === "approved"
      ? (props.approvedLabel ?? props.label)
      : status === "pending"
        ? (props.pendingLabel ?? props.label)
        : props.label;
  return { status, text, approve, gesture, held, touch };
}
