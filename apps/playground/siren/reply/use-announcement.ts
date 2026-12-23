import { useEffect, useRef } from "react";
import { AccessibilityInfo } from "react-native";

/** Announces each meaningful change of a reply once, never streamed words. */
export function useAnnouncement(message: string | undefined) {
  const last = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (message === last.current) return;
    last.current = message;
    if (message) AccessibilityInfo.announceForAccessibility(message);
  }, [message]);
}
