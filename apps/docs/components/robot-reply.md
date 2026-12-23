# RobotReply

`siren-ui add robot-reply` copies the component, the robot, and the approval and tilt code it shares with [LiquidReply](./liquid-reply). Dependencies: core, React Native Skia, Reanimated/Worklets, Gesture Handler, and Haptics. iOS/Android supported; web experimental; Expo Go supported. Wrap gesture roots.

A tiny robot performs the reply. It paces while the assistant thinks, walks along the line as words appear in its footsteps, stops at the full stop to light a list with its torch, and flips down onto the approve button. While the button is held, it walks the approval across.

```tsx
<RobotReply
  phase={phase}
  text={answer}
  items={places.map((place) => ({
    id: place.id,
    label: place.name,
    detail: place.time,
  }))}
  approval={{
    label: "Hold to book",
    approvedLabel: "Booked",
    onApprove: () => book(),
  }}
  backgroundColor="#FFFFFF"
/>
```

## Phases

| Phase       | What the robot does                          | Move here when                |
| ----------- | -------------------------------------------- | ----------------------------- |
| `idle`      | Is not there                                 | Nothing has been asked        |
| `thinking`  | Paces, hand on chin                          | The request is sent           |
| `working`   | Shines its torch at the step that is running | A tool call starts            |
| `answering` | Walks with the text                          | The first token arrives       |
| `listing`   | Lights `items`, row by row                   | The answer has a list to show |
| `approval`  | Jumps to the button and waits                | The answer needs a decision   |
| `complete`  | Rests, then powers down                      | The reply is finished         |

Your application owns the phase, and can change it at any time. The robot finishes what the reader still needs, faster, before it jumps. Holding the button skips the rest.

The phases, `steps`, `text`, and `approval` match [LiquidReply](./liquid-reply), so an application can let people choose. `items` and `listing` are specific to the robot.

## Options

- `tint` colors the robot and the filled button.
- `backgroundColor` and `textColor` decide how light and shadow look. Pass both in dark mode.
- `size` defaults to `1`, about 30 points tall. Lines of text grow to make room.
- `dim` softly darkens the text and list while the torch is on. It never reaches past the reply's own content.
- `edgeInset` is the distance from the reply to the screen edge, 16 by default. At the end of a line the robot runs out of sight there and comes in from the other side.
- `walkLines` defaults to `6`. In longer answers the robot then leaves the reader in peace and returns at the end.
- `tilt` makes the robot lean and raise its arms to balance when the device tilts. It never runs on web.
- `paused` stops the robot and the sensor, and shows all content.

## Accessibility

The answer and list are ordinary text from the start, only transparent until the robot reaches them, so screen readers never wait. If the robot is late, everything appears by itself. Phases, steps, and the finished answer are announced once. The button approves with a single screen-reader activation. With Reduced Motion the robot stands still, everything is visible at once, and tilt is off.

## Limits

- The torch and dimming suit solid backgrounds best.
- Right-to-left text mirrors the whole performance.
- Rich text is not supported: `text` is one plain string.
- React Native Web measures text word by word, which is slower for long answers.

<!--@include: ./_shared.md-->
