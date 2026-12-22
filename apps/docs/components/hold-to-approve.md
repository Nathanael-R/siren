# HoldToApprove

`siren-ui add hold-to-approve` copies the button and the liquid engine. Dependencies: core, React Native Skia, Reanimated/Worklets, Gesture Handler, and Haptics. iOS/Android supported; web experimental; Expo Go supported. Wrap gesture roots.

Use it for actions an assistant should not take alone. Liquid rises under the finger and sloshes as it moves. Releasing early drains it.

```tsx
<HoldToApprove
  label="Hold to send"
  pendingLabel="Sending"
  approvedLabel="Sent"
  onApprove={() => sendDraft()}
  onError={(error) => showMessage(error)}
/>
```

- `onApprove` runs once per completed hold. Return a promise to keep the button full until it settles. If it rejects, the liquid drains and `onError` runs; without `onError` the rejection is reported as unhandled.
- `approved` overrides the internal state, for example to restore a past decision.
- `holdDurationMs` defaults to 1100.
- `font` sets the Skia font of the label.

`tint`, `clarity`, `thickness`, `backgroundColor`, `textColor`, `tilt`, and `paused` work as described in [LiquidReply](./liquid-reply#look). Tilting moves the liquid but never changes how much there is, so progress stays honest.

A quick swipe that starts on the button still scrolls the page. Screen readers and switches approve with a single activation, so the action behind it should still be safe to undo where possible.

<!--@include: ./_shared.md-->
