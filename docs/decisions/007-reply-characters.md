# ADR 007: reply characters and the robot

**Status:** Accepted pending physical-device feel and performance verification

## Context

`LiquidReply` showed that one continuous performance can carry a reply. A second character, a tiny robot, should work in the same place without a second set of rules.

## Decision

- Characters share phases, the approval behavior, the tilt sensor, and announcements. That code lives in `reply/`. Each character owns its simulation and drawing, in `liquid/` and `robot/`.
- `RobotReply` adds a `listing` phase, because it lights a list that belongs under the answer.
- The robot is simulated, not played back. Feet plant and swing by distance walked, and the head, antenna, and body hang off springs. It therefore matches any streaming speed.
- It is drawn as a Skia picture recorded on the UI thread. It needs no shader, and paints are reused between frames.
- Words appear in its footsteps. The full text is always laid out, with the unseen part transparent, so nothing reflows and screen readers get all of it.
- Reading never depends on the animation. Content appears by itself after 2.5 seconds, plus time for list rows, and at once with Reduced Motion or while paused. Holding the approve button skips whatever is left of the show.
- It walks six lines by default, then leaves until the answer ends. When text arrives faster than it can walk, it goes straight to the newest line.
- It powers down eight seconds after its last job, and stops redrawing.

## Limits

- Lines need 38 points at the default size, so the robot does not cover the line above.
- Character positions inside a line are estimated from its width, because React Native reports lines and not words. A word can appear a few points early or late.
- At a line's end it runs out of sight at `edgeInset`. If that does not match the real margin, it seems to vanish before the screen edge.

## Verification so far

The simulation is tested directly, and the component was run in the web playground. No device measurement exists. See `docs/performance/robot.md`.
