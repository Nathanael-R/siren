# Recorder architecture

The framework-independent `RecorderController` owns transitions, timing, limits, and typed errors. `useExpoVoiceRecorder` synchronizes permissions and Expo Audio resources. Exported primitives own presentation and composed blocks reuse them.

A release, cancel, or lock made while the microphone is still starting is applied as soon as setup finishes. A system interruption or a move to the background pauses the recording and sets `snapshot.interrupted`; only the user resumes it.
