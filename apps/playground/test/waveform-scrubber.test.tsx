import { fireEvent, render } from "@testing-library/react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { WaveformScrubber } from "../siren/components/waveform-scrubber";

const samples = [0.12, 0.42, 0.8, 0.36, 0.92, 0.54, 0.2];

it("keeps seeking available without relying on drag motion", () => {
  const onSeek = jest.fn();
  const screen = render(
    <GestureHandlerRootView>
      <WaveformScrubber
        samples={samples}
        positionMs={15_000}
        durationMs={60_000}
        onSeek={onSeek}
        reducedMotion
      />
    </GestureHandlerRootView>,
  );

  const scrubber = screen.getByRole("adjustable", {
    name: "Audio position",
  });
  expect(scrubber.props.accessibilityValue).toMatchObject({
    min: 0,
    max: 60_000,
    now: 15_000,
  });

  fireEvent(scrubber, "accessibilityAction", {
    nativeEvent: { actionName: "increment" },
  });
  expect(onSeek).toHaveBeenCalledWith(18_000);
});
