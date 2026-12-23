# HaloSpinner

`siren-ui add halo-spinner` copies the source. Dependencies: core, React Native Skia, and Reanimated/Worklets. iOS/Android supported; web experimental; Expo Go supported.

Light flowing around a ring. It steadies and draws a tick when `status` becomes `done`.

```tsx
<HaloSpinner size={40} status={loading ? "busy" : "done"} />
```

It works from about 16 points upward. The glow reaches a little past `size`, so leave some room. `colors` takes four colors, and `doneColor` colors the tick. The ring is made for dark or colored surfaces; on white, choose deeper colors.

It reports itself as a progress bar with a busy state. Set `accessibilityLabel` to say what is loading. Each spinner has its own canvas, so prefer one per screen area to one per row.
