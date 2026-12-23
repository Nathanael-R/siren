# DarkroomImage

`siren-ui add darkroom-image` copies the source. Dependencies: core, React Native Skia, and Reanimated/Worklets. iOS/Android supported; web experimental; Expo Go supported.

Brings a generated image up like a photographic print, darkest parts first. Touching it stirs the developer.

```tsx
<DarkroomImage source={imageUrl} alt="Hills at sunset" progress={progress} />
```

Leave `source` out while there is nothing to show, and it stays blank paper. Pass `progress` from 0 to 1 if your generator reports it. Otherwise the image develops over `durationMs` once it has loaded. It finishes as exactly the original image.

`alt` is required. `onError` receives loading failures; show your own message, because the paper stays blank. With Reduced Motion the image simply appears.
