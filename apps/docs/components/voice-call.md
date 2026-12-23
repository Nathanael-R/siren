# VoiceCall

`siren-ui add voice-call` copies the source. Dependencies: core, Haptics, Gesture Handler, React Native Skia, and Reanimated/Worklets. iOS/Android supported; web experimental; Expo Go supported. Wrap gesture roots.

A voice call drawn as two tides of soft light. The person's voice rises from below, the assistant's comes down from above, and they gather in the middle while it thinks. When the call ends, the light closes into a line and fades with a gentle goodbye.

```tsx
const sounds = useInterfaceSounds({ goodbye: "soft" });

<VoiceCall
  state={session.state}
  inputLevel={inputLevel}
  outputLevel={outputLevel}
  muted={muted}
  onMuteChange={setMuted}
  caption={caption}
  elapsedMs={elapsedMs}
  onEnd={session.end}
  onClosed={() => router.back()}
  sounds={sounds}
/>;
```

Your application owns the call. Set `state` to `connecting`, `listening`, `thinking`, `speaking`, or `ended`. `connecting` plays hello and `ended` plays goodbye. `onClosed` runs when the light has gone, which is the moment to leave the screen.

- `inputLevel` and `outputLevel` are loudness from 0 to 1. Pass Reanimated shared values, so audio frames do not render React.
- `caption` shows words as they arrive.
- `personColors` and `assistantColors` take three colors each. `backgroundColor` and `textColor` decide light or dark.
- The component does not record or play the conversation.

## Accessibility

State changes are announced once. The state is always written, so color is never the only sign. Reduced Motion keeps the light but stops it pulsing with the voice.
