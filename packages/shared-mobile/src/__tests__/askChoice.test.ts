import { Alert, type AlertButton } from "react-native";
import { askChoice } from "../utils/askChoice";

const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});

beforeEach(() => alert.mockClear());

function shown() {
  const [title, message, buttons, options] = alert.mock.calls[0];
  return { title, message, buttons: buttons ?? [], options: options ?? {} };
}

describe("askChoice", () => {
  it("shows the question with its buttons, and lets Back and a tap outside dismiss it", () => {
    const cancel = { text: "Keep", style: "cancel" } as const;
    const confirm: AlertButton = { text: "Delete", style: "destructive", onPress: jest.fn() };

    askChoice("Delete it?", "It can't come back.", [cancel, confirm]);

    expect(shown()).toMatchObject({ title: "Delete it?", message: "It can't come back.", buttons: [cancel, confirm] });
    expect(shown().options.cancelable).toBe(true);
  });

  it("treats a dismissal as the first button, never as a confirmation", () => {
    const onKeep = jest.fn();
    const onConfirm = jest.fn();

    askChoice("Delete it?", undefined, [
      { text: "Keep", style: "cancel", onPress: onKeep },
      { text: "Delete", style: "destructive", onPress: onConfirm },
    ]);
    shown().options.onDismiss?.();

    expect(onKeep).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("dismisses quietly when the first button does nothing", () => {
    askChoice("Stay?", undefined, [{ text: "Stay", style: "cancel" }]);

    expect(() => shown().options.onDismiss?.()).not.toThrow();
  });
});
