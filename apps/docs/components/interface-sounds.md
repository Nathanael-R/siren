# useInterfaceSounds

`siren-ui add interface-sounds` copies the source. Dependencies: Expo Audio. iOS/Android supported; web experimental; Expo Go supported.

Quiet cues for AI interfaces, rendered on the device from a few notes. There are no audio files.

```tsx
const sounds = useInterfaceSounds({ enabled: soundOn, goodbye: "wood" });

sounds.play("done");
<PromptComposer sounds={sounds} {...props} />;
```

Cues: `hello`, `goodbye`, `mute`, `unmute`, `send`, `stop`, `tick`, `undo`, `away`, `card`, and `done`. The goodbye is `soft`, `wood`, or `glass`. Edit `siren/sounds/cues.ts` to write your own.

`VoiceCall`, `PromptComposer`, `EffortDial`, `SourceFan`, and `UndoFuse` accept the result as `sounds`, and stay silent without it.

- Connect `enabled` to a setting. Many people want silent interfaces.
- The hook never changes the audio mode. Your application decides whether cues respect the silent switch and mix with other audio.
- A sound never carries meaning alone. Everything is also visible, and announced where it matters.
