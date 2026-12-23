# EffortDial

`siren-ui add effort-dial` copies the source. Dependencies: core, Haptics, Gesture Handler, React Native Skia, and Reanimated/Worklets. iOS/Android supported; web experimental; Expo Go supported.

A dial for choosing how hard an assistant thinks. It clings to each click, then lets go, with a haptic and an optional sound. Wrap gesture roots.

```tsx
<EffortDial
  options={[
    { value: "quick", label: "Quick", detail: "A moment’s thought" },
    { value: "deep", label: "Deep", detail: "Works through it" },
  ]}
  value={effort}
  onChange={setEffort}
/>
```

List options from least to most effort. Two to seven work best. Turn it, or tap anywhere around it. Screen readers get an adjustable control that announces the label and detail.
