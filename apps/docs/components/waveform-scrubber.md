# WaveformScrubber

`siren-ui add waveform-scrubber` copies a self-contained interactive waveform scrubber. Dependencies: core, Gesture Handler, and Reanimated/Worklets. iOS/Android supported; web experimental; Expo Go supported. Wrap roots with `GestureHandlerRootView`.

```tsx
<WaveformScrubber
  samples={samples}
  positionMs={positionMs}
  durationMs={durationMs}
  onSeek={seek}
  onSeekPreview={preview}
/>
```

Drag and tap seek with a UI-thread playhead; React does not rerender for every drag frame. During a drag, a bounded set of bars nearest the finger lift to clarify the active seek position without changing the underlying amplitude data. Playback updates interpolate linearly between audio-status samples, while preview callbacks are throttled and the final seek remains distinct. Accessibility actions seek in five-percent/one-second steps, Reduced Motion removes the proximity lift, and RTL reverses geometry.

<!--@include: ./_shared.md-->
