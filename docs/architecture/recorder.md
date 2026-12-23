# Recorder architecture

`RecorderController` owns valid state transitions, accumulated millisecond timing, minimum/maximum duration, typed errors, interruption state, and completed recording metadata without React or Expo. `useExpoVoiceRecorder` owns permission checks, `expo-audio` setup/disposal, metering conversion, and controller subscription. Visual components remain controlled.

Permission requests are explicit by default. Cancelled temporary files remain managed by the audio engine; completed results become application-owned. Partial URIs are surfaced after interruptions and never silently deleted.

One press of record is one session, from the first permission check to native cleanup. A release, cancel, or lock that arrives while setup is pending is remembered and applied, so the microphone never starts after the user has let go. Every session records to a new file, and the audio session returns to playback when it ends.

When the system pauses capture, or the app moves to the background, the recording becomes `paused` with `interrupted: true`. It stays paused until the user resumes or finishes it. See [ADR 005](../decisions/005-recorder-interruptions.md).
