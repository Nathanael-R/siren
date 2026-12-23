# LiquidReply

`siren-ui add liquid-reply` copies the component, the liquid engine it shares with [LiquidThinking](./liquid-thinking) and [HoldToApprove](./hold-to-approve), and their shader. Dependencies: core, React Native Skia, Reanimated/Worklets, Gesture Handler, and Haptics. iOS/Android supported; web experimental; Expo Go supported. Wrap gesture roots.

One body of liquid carries a whole reply. A drop falls and spreads into a wave while the assistant thinks, pinches into one drop per step, follows the text as it streams, lands on the final full stop, and drops into the approve button.

```tsx
<LiquidReply
  phase={phase}
  energy={tokensPerSecond / 80}
  steps={toolCalls.map((call) => ({
    id: call.id,
    label: call.title,
    detail: call.summary,
    done: call.finished,
  }))}
  text={answer}
  approval={{
    label: "Hold to book",
    approvedLabel: "Booked",
    onApprove: () => book(),
  }}
  backgroundColor="#FFFFFF"
/>
```

## Phases

| Phase       | Shows                          | Move here when                     |
| ----------- | ------------------------------ | ---------------------------------- |
| `idle`      | Nothing                        | Nothing has been asked             |
| `thinking`  | The wave                       | The request is sent                |
| `working`   | Steps, with the first open one | A tool call starts                 |
| `answering` | Text, followed by a drop       | The first token arrives            |
| `approval`  | The approve button             | The answer needs a decision        |
| `complete`  | The finished answer            | The reply ends without needing one |

Your application owns the phase. Skip any you do not need, in any order. Siren never calls a model or runs a timeline of its own.

## Look

- `tint` is the color of the liquid.
- `clarity` runs from `0`, solid color, to `1`, a clear drop that bends the approve label behind it.
- `thickness` runs from `0`, water, to `1`, syrup.
- `backgroundColor` must match the solid surface behind the component, because clear liquid is lit against it. Gradients and images are not supported behind it.
- `textColor` applies to the text and the button outline. Pass both colors in dark mode, and consider a lower `clarity` there: clear liquid has little light to bend on black.
- `tilt` lets the liquid run downhill with the device. It is on by default and never runs on web.
- `paused` stops the simulation and the sensor. Set it when the screen is not focused.

## Accessibility

Labels, steps, and text are ordinary text, and the liquid is hidden from assistive technology. Thinking, each step, and the finished answer are announced once; streamed words are not. The button approves with a single screen-reader activation, without holding. Reduced Motion stills the liquid and turns tilt off while keeping progress visible.

## Limits

- The liquid follows left-to-right and right-to-left text, but the approve label is a single line that shrinks to fit.
- The label uses the platform's sans-serif through Skia. Pass `font` for a custom one, and on web, where the label otherwise does not bend.
- React Native Web cannot follow every text layout change.

<!--@include: ./_shared.md-->
