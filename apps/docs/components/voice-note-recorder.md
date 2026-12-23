# VoiceNoteRecorder

`siren-ui add voice-note-recorder` resolves all recorder primitives plus the Expo hook. iOS/Android supported; web experimental; Expo Go may run bundled APIs, but release verification requires a development build. Wrap the application root and modal roots with `GestureHandlerRootView`, and configure microphone permission copy.

```tsx
<VoiceNoteRecorder
  minimumDurationMs={500}
  maximumDurationMs={60_000}
  onComplete={(recording) => saveLocally(recording)}
/>
```

`onComplete` runs once, when the user confirms the preview with "Use recording"; the recorder is then ready for another note. Discarding a preview does not call it. If you build your own interface with `useExpoVoiceRecorder`, its `onComplete` runs when recording stops, because the hook has no preview step.

Reaching `maximumDurationMs` stops the recording and opens the preview. A phone call on iOS, or leaving the app on either platform, pauses the recording and shows Resume and Finish. Android does not report phone calls to the recorder, so a call taken without leaving the app may record silence.

For `permission-denied` errors, `canOpenSettings` is true when the system will no longer show its prompt and Settings is the only way to grant access.

The completed recording includes `waveform`, up to 240 normalized peaks measured while recording.

Ready, permission, recording, locked, paused, processing, preview, retry, typed errors, limits, cancellation, interruption, and partial URI recovery are modeled. The result is application-owned; Siren does not upload or persist it.

<!--@include: ./_shared.md-->
