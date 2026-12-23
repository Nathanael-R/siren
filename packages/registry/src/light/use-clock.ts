import { useEffect } from "react";
import {
  useFrameCallback,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";

/** Seconds since mounting. Stops while paused, and slows down when asked. */
export function useClock(running: boolean, speed = 1): SharedValue<number> {
  const clock = useSharedValue(0);
  const rate = useSharedValue(speed);
  useEffect(() => rate.set(speed), [rate, speed]);
  const loop = useFrameCallback(({ timeSincePreviousFrame }) => {
    const seconds = Math.min(0.05, (timeSincePreviousFrame ?? 16) / 1000);
    clock.set(clock.get() + seconds * rate.get());
  }, false);
  useEffect(() => {
    loop.setActive(running);
    return () => loop.setActive(false);
  }, [loop, running]);
  return clock;
}
