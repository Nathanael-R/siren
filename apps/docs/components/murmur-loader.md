# MurmurLoader

`siren-ui add murmur-loader` copies the source. Dependencies: core, React Native Skia, and Reanimated/Worklets. iOS/Android supported; web experimental; Expo Go supported.

A flock that thinks while it waits. Set `status` to `done` and it settles into a tick.

```tsx
<MurmurLoader size={160} status={status} color="#14203F" />
```

It needs at least 80 points to read as a flock. `count` sets how many birds fly, up to 240. Reduced Motion slows the flock to a drift.
