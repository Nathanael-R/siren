import { act, fireEvent, render } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import {
  RobotReply,
  type RobotReplyProps,
} from "../siren/components/robot-reply";
import { withOffsets } from "../siren/robot/use-text-lines";

jest.mock("@shopify/react-native-skia", () => require("./mock-skia").mockSkia);
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Soft: "soft" },
  NotificationFeedbackType: { Success: "success" },
}));

const announce = jest
  .spyOn(AccessibilityInfo, "announceForAccessibility")
  .mockImplementation(() => {});
beforeEach(() => {
  jest.useFakeTimers();
  announce.mockClear();
});
afterEach(() => jest.useRealTimers());

const answer = "Two places have a table.";
const items = [
  { id: "a", label: "Marlow House", detail: "7:30" },
  { id: "b", label: "The Study" },
];
const reply = (overrides: Partial<RobotReplyProps>) => (
  <GestureHandlerRootView>
    <RobotReply phase="thinking" items={items} {...overrides} />
  </GestureHandlerRootView>
);

it("gives screen readers the whole answer and list before it is revealed", () => {
  const screen = render(reply({ phase: "listing", text: answer }));
  expect(screen.getByText(answer)).toBeTruthy();
  expect(screen.getByLabelText("1. Marlow House, 7:30")).toBeTruthy();
  expect(screen.getByLabelText("2. The Study")).toBeTruthy();
  expect(announce).toHaveBeenCalledWith(answer);
});

it("never leaves text invisible when the robot does not get there", () => {
  const screen = render(reply({ phase: "answering", text: answer }));
  const hidden = () => screen.queryByText(answer, { exact: true });
  const unseen = () =>
    JSON.stringify(screen.toJSON()).includes('"color":"transparent"');
  expect(hidden()).toBeTruthy();
  expect(unseen()).toBe(true);
  act(() => jest.advanceTimersByTime(3_000));
  expect(unseen()).toBe(false);
});

it.each([{ reducedMotion: true }, { paused: true }])(
  "shows all content immediately with %j",
  (setting) => {
    const screen = render(
      reply({ phase: "answering", text: answer, ...setting }),
    );
    expect(JSON.stringify(screen.toJSON())).not.toContain("transparent");
  },
);

it("announces changes once and approves without a hold", async () => {
  const onApprove = jest.fn();
  const approval = {
    label: "Hold to book",
    approvedLabel: "Booked",
    onApprove,
  };
  const steps = [{ id: "s", label: "Searching", detail: "38 places" }];
  const screen = render(reply({ approval }));
  expect(screen.getByRole("progressbar", { name: "Thinking" })).toBeTruthy();
  screen.rerender(reply({ approval, steps, phase: "working" }));
  expect(screen.getByLabelText("Searching")).toBeTruthy();
  for (const phase of ["answering", "listing", "approval"] as const)
    screen.rerender(reply({ approval, phase, text: answer }));
  await act(async () => {
    fireEvent(
      screen.getByRole("button", { name: "Hold to book" }),
      "accessibilityAction",
      { nativeEvent: { actionName: "activate" } },
    );
  });
  expect(onApprove).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("button", { name: "Booked" })).toBeTruthy();
  expect(announce.mock.calls.map(([message]) => message)).toEqual([
    "Thinking",
    "Searching",
    answer,
    "Booked",
  ]);
});

it("matches measured lines to the text they hold", () => {
  const box = { x: 0, y: 0, width: 10, height: 10 };
  const lines = withOffsets("one two\n\ntwo three", [
    { ...box, text: "one two\n" },
    { ...box, text: "\n" },
    { ...box, text: "two three" },
  ]);
  expect(lines.map(({ start, length }) => [start, length])).toEqual([
    [0, 7],
    [7, 0],
    [9, 9],
  ]);
});
