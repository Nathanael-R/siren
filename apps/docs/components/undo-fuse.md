# UndoFuse

`siren-ui add undo-fuse` copies the source. Dependencies: core, Haptics, React Native Skia, and Reanimated/Worklets. iOS/Android supported; web experimental; Expo Go supported.

Shows how long someone has to stop an action, as a fuse burning around the card.

```tsx
<UndoFuse
  key={message.id}
  title="Sending your reply to Dana"
  expiredTitle="Sent to Dana"
  undoneTitle="Kept as a draft"
  onExpire={() => send(message)}
  onUndo={() => keepDraft(message)}
/>
```

Do the real work in `onExpire`, which runs once if nobody stops it. Use a new `key` for each action.

**If the component unmounts first, neither callback runs.** Keep it mounted above navigation, or decide in your application what happens to pending work.

`durationMs` is 7 seconds. When a screen reader is on, it is at least `screenReaderDurationMs`, 20 seconds, and the action is announced with the way to undo it. Reduced Motion removes the sparks and keeps the fuse.
