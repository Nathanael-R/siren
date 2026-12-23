# Manual device matrix

Unchecked means not performed. Record model, OS, build profile, date, and notes when completing a row.

| Verification                                   | iOS physical device | Android physical device | Notes                                  |
| ---------------------------------------------- | ------------------- | ----------------------- | -------------------------------------- |
| Real microphone input and latency              | [ ]                 | [ ]                     | Required before stable                 |
| Mid-range hardware / sustained 60 FPS baseline | N/A                 | [ ]                     | Record JS and UI frames separately     |
| Bluetooth route change                         | [ ]                 | [ ]                     | Disconnect during play and record      |
| Wired headphones where supported               | [ ]                 | [ ]                     | Route and unplug behavior              |
| Phone-call interruption and partial recovery   | [ ]                 | [ ]                     | No silent restart/discard              |
| Background and foreground                      | [ ]                 | [ ]                     | Foreground recorder promise only       |
| VoiceOver / TalkBack                           | [ ] VoiceOver       | [ ] TalkBack            | Labels, adjustable seek, announcements |
| RTL gestures and layout                        | [ ]                 | [ ]                     | Cancel mirrors; vertical lock does not |
| Reduced motion and high contrast               | [ ]                 | [ ]                     | No color-only state                    |
| Long-running memory behavior                   | [ ]                 | [ ]                     | Recorder, player, waveform, visualizer |
| Liquid tilt direction and slosh                | [ ]                 | [ ]                     | Also landscape; no permission prompt   |
| Liquid hold, early release, and scrolling      | [ ]                 | [ ]                     | A quick swipe must still scroll        |
| Robot walk and word reveal on real text layout | [ ]                 | [ ]                     | Also a custom font and Dynamic Type    |
| Robot line wrap at the screen edge             | [ ]                 | [ ]                     | Set edgeInset to the real margin       |
| Robot frame rate while the torch is on         | [ ]                 | [ ]                     | The most drawing it does               |
| Liquid label font, Dynamic Type, dark surface  | [ ]                 | [ ]                     | Skia draws the approve label           |
| Voice call light on a full screen              | [ ]                 | [ ]                     | Also dark, and a ten-minute call       |
| Interface sounds: level, delay, silent switch  | [ ]                 | [ ]                     | Also during a real voice session       |
| Effort dial inside a scrolling screen          | [ ]                 | [ ]                     | Turning must not scroll the page       |
| Undo fuse with TalkBack and VoiceOver          | [ ]                 | [ ]                     | Time to find Undo                      |
| Permission denial and Settings recovery        | [ ]                 | [ ]                     | Include permanent block                |
| Rapid start/stop and cleanup/remount           | [ ]                 | [ ]                     | Inspect stale audio resources          |

No manual device checks have been completed in this repository build.
