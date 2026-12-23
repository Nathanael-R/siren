import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import { useCallback, useEffect, useMemo, useRef } from "react";
import {
  cues,
  goodbyes,
  renderCue,
  toWavUri,
  type Goodbye,
  type SoundCue,
  type SoundPlayer,
} from "../sounds/cues";

export type InterfaceSoundsOptions = {
  /** Connect this to a setting. People often want interfaces to be silent. */
  enabled?: boolean;
  /** 0 to 1. Cues are quiet at 1. */
  volume?: number;
  /** Which tone ends a call. */
  goodbye?: Goodbye;
};

/**
 * Plays small synthesized cues. Pass the result to components that accept
 * `sounds`. It never changes the audio mode, so your application decides whether
 * cues respect the silent switch and mix with other audio.
 */
export function useInterfaceSounds({
  enabled = true,
  volume = 1,
  goodbye = "soft",
}: InterfaceSoundsOptions = {}): SoundPlayer {
  const players = useRef(new Map<string, AudioPlayer>());
  useEffect(() => {
    const created = players.current;
    return () => {
      for (const player of created.values()) player.remove();
      created.clear();
    };
  }, []);

  const play = useCallback(
    (cue: SoundCue) => {
      if (!enabled) return;
      const key = cue === "goodbye" ? `goodbye:${goodbye}` : cue;
      try {
        let player = players.current.get(key);
        if (!player) {
          const score = cue === "goodbye" ? goodbyes[goodbye] : cues[cue];
          player = createAudioPlayer({ uri: toWavUri(renderCue(score)) });
          players.current.set(key, player);
        } else void player.seekTo(0);
        player.volume = Math.min(1, Math.max(0, volume));
        player.play();
      } catch {
        // A missing cue must never break the action it belongs to.
      }
    },
    [enabled, goodbye, volume],
  );
  return useMemo(() => ({ play }), [play]);
}
