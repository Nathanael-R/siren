# ADR 008: light, loaders, controls, and interface sounds

**Status:** Accepted pending physical-device feel and performance verification

## Context

AI applications need more than replies: a voice call, waiting states, a composer, and controls for effort, sources, and undo. They should share one level of craft without becoming one large dependency.

## Decision

- Each component is its own registry entry. Shared code is copied with it from `light/`, `loaders/`, `controls/`, `voice/`, and `sounds/`.
- `VoiceCall` draws two tides of light, one per speaker, so who is talking is visible without reading. It is provider-neutral: the application owns the call state and passes audio levels, preferably as shared values.
- Soft light has no fine detail, so `VoiceCall` draws a third of the pixels each way and scales up.
- Sounds are written as notes and rendered to WAV data on the device by `useInterfaceSounds`. There are no audio files to license or copy, and every value is editable. `expo-audio` stays a dependency of that hook only; components accept a small `SoundPlayer` instead.
- Sound is opt-in for each component, never carries meaning alone, and never changes the application's audio mode.
- `UndoFuse` is decided by a timer and not by its drawing, so a dropped frame cannot send early. Screen reader users get 20 seconds by default.
- `EffortDial` and `SourceFan` work without gestures. `DarkroomImage` ends as the exact original image.

## Limits

- The Web Audio prototype had a small room reverb. The rendered cues are dry.
- `DarkroomImage` develops by itself once loaded unless the application has real progress. It must not be used to imply progress that does not exist.
- `UndoFuse` lives with its screen. If it unmounts, `onExpire` does not run, so the application must decide what happens to pending work.

## Verification so far

The shaders are compiled and drawn by Skia's WebAssembly build, the cues are checked for level and clicks, and the components were run in the web playground. No device measurement exists. See `docs/performance/studio.md`.
