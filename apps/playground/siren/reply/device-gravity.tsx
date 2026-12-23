import { useEffect } from "react";
import {
  SensorType,
  useAnimatedReaction,
  useAnimatedSensor,
  type SharedValue,
} from "react-native-reanimated";

export type Gravity = { x: number; y: number };

export const uprightGravity: Gravity = { x: 0, y: 1 };

/**
 * Feeds the device's gravity to an animation. Mount it only while that
 * animation is visible: the sensor runs for as long as this component exists.
 */
export function DeviceGravity({ value }: { value: SharedValue<Gravity> }) {
  const { sensor } = useAnimatedSensor(SensorType.GRAVITY, { interval: 16 });
  useAnimatedReaction(
    () => sensor.get(),
    ({ x, y }) => {
      // Reanimated reports m/s² with y pointing up the screen. All zeros means
      // no reading has arrived yet.
      if (x !== 0 || y !== 0) value.set({ x: x / 9.81, y: -y / 9.81 });
    },
  );
  useEffect(() => () => value.set(uprightGravity), [value]);
  return null;
}
