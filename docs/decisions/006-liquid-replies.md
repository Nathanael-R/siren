# ADR 006: liquid AI replies

**Status:** Accepted pending physical-device feel and performance verification

## Context

Siren now covers AI replies as well as voice. Most loading indicators are isolated: a spinner disappears and text appears. The gap worth filling is the change between states.

## Decision

- One simulation holds every shape. Drops are capsules on springs that thin as they stretch. Surfaces are 24 columns joined by tension, so ripples travel and reflect. Phases move the same drops, so nothing is swapped out.
- The simulation is plain worklet code with no React or Skia import. It runs on the UI thread, is seeded, and is tested directly.
- React Native Skia draws it with one runtime shader. ADR 003 asks for evidence before using Skia; melting shapes, refraction, and per-pixel lighting cannot be drawn with native views, which is the case the specification reserves Skia for. Skia is a dependency of these three entries only.
- SkSL allows only constant array indices, so the shader sums a spline over every column once per pixel. Only the bounds that hold liquid are shaded.
- Clear liquid needs to know what is behind it. Applications pass a solid `backgroundColor`, and the approve label is drawn by Skia so it can bend. Refracting arbitrary views would need a screen capture per frame.
- The simulation always covers the time a frame took, in small steps. A slow device drops frames, but a hold still takes as long as it promises.
- The shader has one exit. On an Android emulator, returning early left a dashed line around the liquid.
- Tilt uses Reanimated's gravity sensor, which has the same sign on both platforms. Raw acceleration does not, so shakes are not included. The sensor is mounted only while the liquid runs.
- Tilt moves liquid but never changes how much there is, so a tilted button still shows progress honestly.
- The hold rises on touch and activates after 180 ms, so a quick swipe still scrolls. Assistive technology approves with one activation.

## Verification so far

The shader is compiled and rendered by Skia's own WebAssembly build in the registry tests. The components were run in the web playground. No device measurement exists, so no performance claim is made. See `docs/performance/liquid.md`.
