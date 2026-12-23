import { WithSkiaWeb } from "@shopify/react-native-skia/lib/module/web";
import { useSyncExternalStore } from "react";
import { Text } from "react-native";

/** Skia runs as WebAssembly on web, so it has to load before the screen. */
const canvasKit = "https://cdn.jsdelivr.net/npm/canvaskit-wasm@0.41.0/bin/full";

const subscribe = () => () => {};

export default function LiquidScreen() {
  // Static rendering has no WebAssembly, so wait for the browser.
  const inBrowser = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  if (!inBrowser) return <Text>Loading Skia</Text>;
  return (
    <WithSkiaWeb
      opts={{ locateFile: (file: string) => `${canvasKit}/${file}` }}
      getComponent={() => import("@/components/liquid-showcase")}
      fallback={<Text>Loading Skia</Text>}
    />
  );
}
