# ADR 005: recorder interruptions and session cleanup

**Status:** Accepted pending physical-device verification

## Context

`expo-audio` 57 pauses recorders natively when the app enters the background and, on iOS, when another app takes the audio session. It does not notify JavaScript, and it resumes every paused recorder by itself on return to the foreground, including one the user paused. On iOS, calling `prepareToRecordAsync()` without options reuses the previous file URL, and leaving `allowsRecording` enabled keeps playback routed to the earpiece.

## Decision

- A system pause becomes the existing `paused` state with `interrupted: true`, not an error. The file is still open and can be resumed or finished.
- Siren never turns the microphone back on. If native code resumes a paused recorder, the hook pauses it again. Resuming after an interruption is hands-free, because the original hold gesture has ended.
- `recording-interrupted` errors are reserved for sessions native code has ended, and carry a partial URI when one exists.
- Every session passes recording options to `prepareToRecordAsync`, which creates a new file. An application-owned recording is never overwritten.
- Every session returns the audio mode to playback when it ends. Applications with their own audio mode should reapply it after recording.

## Limitations

Android does not tell the recorder about phone calls. A call taken without leaving the app can record silence. Detecting it would need native code, which v0.1 avoids. The reconcile interval is 100 ms, so a native resume can capture up to that much audio before it is paused again.
