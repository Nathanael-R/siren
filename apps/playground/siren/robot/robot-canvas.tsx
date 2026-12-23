import {
  Canvas,
  Picture,
  createPicture,
  type SkPicture,
} from "@shopify/react-native-skia";
import { useEffect, useMemo } from "react";
import {
  I18nManager,
  Platform,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import {
  runOnJS,
  useFrameCallback,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";
import {
  DeviceGravity,
  uprightGravity,
  type Gravity,
} from "../reply/device-gravity";
import { createRobotInk, drawRobot } from "./draw";
import {
  createRobot,
  stepRobot,
  type RobotScene,
  type RobotState,
} from "./simulation";

export type RobotButton = { progress: number; dip: number };

export type RobotCanvasProps = {
  scene: RobotScene;
  /** Where the scene's origin sits inside the canvas. */
  originX: number;
  originY: number;
  tint: string;
  backgroundColor: string;
  dim: { x: number; y: number; width: number; height: number } | null;
  tilt: boolean;
  paused: boolean;
  held: SharedValue<boolean>;
  /** Written every frame, so the button can fill and dip with the robot. */
  button: SharedValue<RobotButton>;
  /** How many characters, and how many half rows, the robot has revealed. */
  onReveal: (characters: number, halfRows: number) => void;
  onFilled: () => void;
  style?: StyleProp<ViewStyle>;
};

export function RobotCanvas({
  scene,
  originX,
  originY,
  tint,
  backgroundColor,
  dim,
  tilt,
  paused,
  held,
  button,
  onReveal,
  onFilled,
  style,
}: RobotCanvasProps) {
  const ink = useMemo(
    () => createRobotInk(tint, backgroundColor),
    [backgroundColor, tint],
  );
  const sceneValue = useSharedValue(scene);
  useEffect(() => sceneValue.set(scene), [scene, sceneValue]);
  const gravity = useSharedValue<Gravity>(uprightGravity);
  // Created on the UI thread and changed in place there, frame by frame.
  const robot = useSharedValue<RobotState | null>(null);
  const revealed = useSharedValue({ characters: -1, halfRows: -1 });
  const blank = useMemo(() => createPicture(() => {}), []);
  const picture = useSharedValue<SkPicture>(blank);
  const mirrored = I18nManager.isRTL;

  const loop = useFrameCallback(({ timeSincePreviousFrame }) => {
    const current = sceneValue.get();
    const state = robot.get() ?? createRobot();
    if (robot.get() === null) robot.set(state);
    const slept = state.asleep;
    stepRobot(
      state,
      current,
      {
        gravityX: mirrored ? -gravity.get().x : gravity.get().x,
        gravityY: gravity.get().y,
        held: held.get(),
      },
      (timeSincePreviousFrame ?? 16) / 1000,
    );
    if (state.filled) {
      state.filled = false;
      runOnJS(onFilled)();
    }
    const seen = revealed.get();
    if (seen.characters !== state.shown || seen.halfRows !== state.lit) {
      revealed.set({ characters: state.shown, halfRows: state.lit });
      runOnJS(onReveal)(state.shown, state.lit);
    }
    if (slept && state.asleep) return;
    button.set({ progress: state.progress, dip: state.dip.value });
    picture.set(
      createPicture((canvas) => {
        "worklet";
        canvas.translate(originX, originY);
        if (mirrored) {
          canvas.translate(current.width, 0);
          canvas.scale(-1, 1);
        }
        drawRobot(canvas, state, ink, current.size, dim);
      }),
    );
  }, false);
  const running = !paused && scene.phase !== "idle";
  useEffect(() => {
    loop.setActive(running);
    return () => loop.setActive(false);
  }, [loop, running]);

  return (
    <>
      {tilt && !scene.reducedMotion && running && Platform.OS !== "web" ? (
        <DeviceGravity value={gravity} />
      ) : null}
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[StyleSheet.absoluteFill, style]}
      >
        <Canvas style={styles.canvas}>
          <Picture picture={picture} />
        </Canvas>
      </View>
    </>
  );
}

const styles = StyleSheet.create({ canvas: { flex: 1 } });
