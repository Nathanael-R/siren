# LiquidThinking

`siren-ui add liquid-thinking` copies the component and the liquid engine. Dependencies: core, React Native Skia, and Reanimated/Worklets. iOS/Android supported; web experimental; Expo Go supported.

```tsx
<LiquidThinking energy={0.6} label="Thinking" backgroundColor="#FFFFFF" />
```

`energy` runs from `0` to `1` and makes the sea rougher. Drive it from something real, such as token rate, or leave the default. Drops leap off the wave only when it is working hard. `width` sets the length of the wave.

`tint`, `clarity`, `thickness`, `backgroundColor`, `textColor`, `tilt`, and `paused` work as described in [LiquidReply](./liquid-reply#look). Use `LiquidReply` when the wave should turn into the answer.

The component is a busy progress bar named by `label`, or by `accessibilityLabel` when the label is empty. Reduced Motion shows a still line.

<!--@include: ./_shared.md-->
