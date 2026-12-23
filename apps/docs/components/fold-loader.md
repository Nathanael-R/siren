# FoldLoader

`siren-ui add fold-loader` copies the source. Dependencies: core, React Native Skia, and Reanimated/Worklets. iOS/Android supported; web experimental; Expo Go supported.

One sheet of paper that folds in half forever. A right triangle folded in half is the same triangle, smaller, so zooming in as it folds never ends.

```tsx
<FoldLoader size={64} colors={["#FFFAF0", "#F0523D"]} />
```

`colors` are the two sides of the paper, and `speed` is folds per second. Reduced Motion folds much more slowly.
