# PromptComposer

`siren-ui add prompt-composer` copies the source. Dependencies: core, Gesture Handler, React Native Skia, and Reanimated/Worklets. iOS/Android supported; web experimental; Expo Go supported. Wrap gesture roots.

A message field with one button that speaks, sends, or stops. Light flows around the edge while the assistant is busy.

```tsx
<PromptComposer
  value={value}
  onChangeText={setValue}
  status={streaming ? "busy" : "ready"}
  onSend={send}
  onStop={stop}
  onSpeak={startVoice}
/>
```

The button speaks when the field is empty, sends when it has text, and stops while `status` is `busy`. Leave `onSpeak` out if there is no voice input. The field stays editable while busy, so people can write their next message.

Its accessible name changes with its job. Translate it with `labels`.
