# SourceFan

`siren-ui add source-fan` copies the source. Dependencies: core and Reanimated/Worklets. iOS/Android supported; web experimental; Expo Go supported.

Sources that open like a hand of cards. Tap one to lift it, then open it.

```tsx
<SourceFan sources={sources} onOpen={({ id }) => openSource(id)} />
```

Each source has an `id`, a `title`, and an optional `origin`. The first five appear as cards, and the label counts all of them. Offer the full list elsewhere if there are more. Translate with `labels`.

Closed, it is one button for screen readers. Open, every card is a button with its full title.
