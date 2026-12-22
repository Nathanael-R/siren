---
"@siren-ui/core": minor
"siren-ui": minor
---

Fix recording lifecycle and CLI argument handling.

- The microphone no longer starts after the user has released or cancelled.
- Pausing keeps the recording, maximum duration stops it, and interruptions pause it until the user resumes.
- Each recording gets its own file and a measured waveform.
- `VoiceNoteRecorder` calls `onComplete` once, on confirmation. `onError` runs once per error.
- `siren-ui add`, `diff`, and `update` work without `--cwd`, and a refused `add` writes nothing.
- Components accept the published prerelease of `@siren-ui/core`.
