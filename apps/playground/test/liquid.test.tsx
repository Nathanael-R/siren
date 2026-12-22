import { act, fireEvent, render } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { AccessibilityInfo } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { HoldToApprove } from "../siren/components/hold-to-approve";
import {
  LiquidReply,
  type LiquidReplyProps,
} from "../siren/components/liquid-reply";
import { LiquidThinking } from "../siren/components/liquid-thinking";

jest.mock("@shopify/react-native-skia", () => require("./mock-skia").mockSkia);
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Soft: "soft" },
  NotificationFeedbackType: { Success: "success" },
}));

const inRoot = (element: ReactElement) => (
  <GestureHandlerRootView>{element}</GestureHandlerRootView>
);
const activate = (element: Parameters<typeof fireEvent>[0]) =>
  act(async () => {
    fireEvent(element, "accessibilityAction", {
      nativeEvent: { actionName: "activate" },
    });
  });
const announce = jest
  .spyOn(AccessibilityInfo, "announceForAccessibility")
  .mockImplementation(() => {});
beforeEach(() => announce.mockClear());

it("describes thinking without relying on motion", () => {
  const screen = render(<LiquidThinking label="Working on it" />);
  expect(
    screen.getByRole("progressbar", { name: "Working on it" }),
  ).toBeTruthy();
});

it("can be approved without a hold gesture, and only once", async () => {
  const onApprove = jest.fn();
  const screen = render(
    inRoot(
      <HoldToApprove
        label="Hold to send"
        approvedLabel="Sent"
        onApprove={onApprove}
      />,
    ),
  );
  const button = screen.getByRole("button", { name: "Hold to send" });
  await activate(button);
  await activate(button);
  expect(onApprove).toHaveBeenCalledTimes(1);
  expect(
    screen.getByRole("button", { name: "Sent", selected: true }),
  ).toBeTruthy();
  expect(announce).toHaveBeenCalledWith("Sent");
});

it("stays pending until the approval settles, and recovers from failure", async () => {
  let fail = (_error: Error) => {};
  const onError = jest.fn();
  const screen = render(
    inRoot(
      <HoldToApprove
        label="Hold to pay"
        pendingLabel="Paying"
        onApprove={() =>
          new Promise<void>((_, reject) => {
            fail = reject;
          })
        }
        onError={onError}
      />,
    ),
  );
  await activate(screen.getByRole("button", { name: "Hold to pay" }));
  expect(
    screen.getByRole("button", { name: "Paying", busy: true }),
  ).toBeTruthy();
  const error = new Error("Declined");
  await act(async () => fail(error));
  expect(onError).toHaveBeenCalledWith(error);
  expect(
    screen.getByRole("button", { name: "Hold to pay", disabled: false }),
  ).toBeTruthy();
});

it("does nothing while disabled", async () => {
  const onApprove = jest.fn();
  const screen = render(
    inRoot(<HoldToApprove label="Hold" disabled onApprove={onApprove} />),
  );
  await activate(screen.getByRole("button", { name: "Hold", disabled: true }));
  expect(onApprove).not.toHaveBeenCalled();
});

it("moves through a reply and announces each change once", async () => {
  const steps = [
    { id: "a", label: "Reading", detail: "3 files" },
    { id: "b", label: "Searching" },
  ];
  const onApprove = jest.fn();
  const props = (overrides: Partial<LiquidReplyProps>) =>
    inRoot(
      <LiquidReply
        phase="thinking"
        steps={steps}
        approval={{ label: "Hold to book", onApprove }}
        {...overrides}
      />,
    );
  const screen = render(props({}));
  expect(screen.getByRole("progressbar", { name: "Thinking" })).toBeTruthy();

  screen.rerender(props({ phase: "working" }));
  expect(screen.getByLabelText("Reading")).toBeTruthy();
  screen.rerender(
    props({
      phase: "working",
      steps: [{ ...steps[0]!, done: true }, steps[1]!],
    }),
  );
  expect(screen.getByLabelText("Reading, 3 files")).toBeTruthy();

  for (const text of ["Table", "Table for", "Table for four."])
    screen.rerender(props({ phase: "answering", text }));
  expect(screen.queryByRole("button")).toBeNull();
  screen.rerender(props({ phase: "approval", text: "Table for four." }));
  expect(screen.getByText("Table for four.")).toBeTruthy();
  expect(screen.getByText("2 steps completed")).toBeTruthy();
  await activate(screen.getByRole("button", { name: "Hold to book" }));
  expect(onApprove).toHaveBeenCalledTimes(1);

  screen.rerender(props({ phase: "complete", text: "Table for four." }));
  expect(announce.mock.calls.map(([message]) => message)).toEqual([
    "Thinking",
    "Reading",
    "Searching",
    "Table for four.",
    "Hold to book",
  ]);
});
