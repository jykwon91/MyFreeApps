import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import LoadingButton from "../components/LoadingButton";
import { lightColors } from "../theme/colors";
import { MIN_TOUCH_TARGET } from "../theme/touchTarget";

interface Deferred {
  promise: Promise<void>;
  resolve: () => void;
  reject: (reason: Error) => void;
}

function deferred(): Deferred {
  let resolve: () => void = () => undefined;
  let reject: (reason: Error) => void = () => undefined;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("LoadingButton", () => {
  it("calls onPress and stays idle for synchronous work", async () => {
    const onPress = jest.fn();
    await render(<LoadingButton onPress={onPress}>Save</LoadingButton>);

    await fireEvent.press(screen.getByRole("button", { name: "Save" }));

    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("loading-button-spinner")).toBeNull();
    expect(screen.getByRole("button").props.accessibilityState).toMatchObject({
      disabled: false,
      busy: false,
    });
  });

  it("shows loading at press time, before the work finishes, then recovers", async () => {
    const work = deferred();
    await render(
      <LoadingButton loadingText="Saving..." onPress={() => work.promise}>
        Save
      </LoadingButton>,
    );

    await fireEvent.press(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByTestId("loading-button-spinner")).toBeTruthy();
    expect(screen.getByText("Saving...")).toBeTruthy();
    expect(screen.queryByText("Save")).toBeNull();
    expect(screen.getByRole("button").props.accessibilityState).toMatchObject({
      disabled: true,
      busy: true,
    });

    await act(async () => {
      work.resolve();
      await work.promise;
    });

    expect(screen.queryByTestId("loading-button-spinner")).toBeNull();
    expect(screen.getByText("Save")).toBeTruthy();
    expect(screen.getByRole("button").props.accessibilityState).toMatchObject({ busy: false });
  });

  it("ignores a second press while the first is in flight", async () => {
    const work = deferred();
    const onPress = jest.fn(() => work.promise);
    await render(<LoadingButton onPress={onPress}>Save</LoadingButton>);
    const button = screen.getByRole("button");

    // Both land before React re-renders, which is what a real double tap does.
    await act(async () => {
      button.props.onClick();
      button.props.onClick();
    });

    expect(onPress).toHaveBeenCalledTimes(1);
    await act(async () => {
      work.resolve();
      await work.promise;
    });
  });

  it("ignores a second press in the same tick when the work is synchronous", async () => {
    const onPress = jest.fn();
    await render(<LoadingButton onPress={onPress}>Save</LoadingButton>);
    const button = screen.getByRole("button");

    await act(async () => {
      button.props.onClick();
      button.props.onClick();
    });

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("can be pressed again once synchronous work is done", async () => {
    const onPress = jest.fn();
    await render(<LoadingButton onPress={onPress}>Save</LoadingButton>);

    await fireEvent.press(screen.getByRole("button"));
    await fireEvent.press(screen.getByRole("button"));

    expect(onPress).toHaveBeenCalledTimes(2);
  });

  it("can be pressed again once async work is done", async () => {
    const work = deferred();
    const onPress = jest.fn(() => work.promise);
    await render(<LoadingButton onPress={onPress}>Save</LoadingButton>);

    await fireEvent.press(screen.getByRole("button"));
    await act(async () => {
      work.resolve();
      await work.promise;
    });
    await fireEvent.press(screen.getByRole("button"));

    expect(onPress).toHaveBeenCalledTimes(2);
  });

  it("can be pressed again after onPress throws", async () => {
    const onPress = jest.fn(() => {
      throw new Error("boom");
    });
    await render(<LoadingButton onPress={onPress}>Save</LoadingButton>);
    const button = screen.getByRole("button");

    expect(() => button.props.onClick()).toThrow("boom");
    expect(() => button.props.onClick()).toThrow("boom");

    expect(onPress).toHaveBeenCalledTimes(2);
  });

  it("disables the Pressable itself, so a loading button gives no press feedback", async () => {
    const { rerender } = await render(<LoadingButton onPress={jest.fn()}>Save</LoadingButton>);
    expect(screen.getByRole("button").props.onStartShouldSetResponder()).toBe(true);

    await rerender(
      <LoadingButton isLoading onPress={jest.fn()}>
        Save
      </LoadingButton>,
    );
    expect(screen.getByRole("button").props.onStartShouldSetResponder()).toBe(false);
  });

  it("draws disabled in the muted colors, not faded, but keeps the variant's colors while busy", async () => {
    const drawn = () => {
      const style = StyleSheet.flatten(screen.getByRole("button").props.style);
      const label = StyleSheet.flatten(screen.getByText("Save").props.style);
      return { background: style.backgroundColor, border: style.borderColor, width: style.borderWidth, opacity: style.opacity, label: label.color };
    };

    const { rerender } = await render(
      <LoadingButton disabled onPress={jest.fn()}>
        Save
      </LoadingButton>,
    );
    expect(drawn()).toEqual({ background: lightColors.muted, border: lightColors.inputBorder, width: 1, opacity: 1, label: lightColors.mutedForeground });

    await rerender(
      <LoadingButton disabled isLoading onPress={jest.fn()}>
        Save
      </LoadingButton>,
    );
    expect(drawn()).toEqual({ background: lightColors.primary, border: "transparent", width: 1, opacity: 1, label: lightColors.primaryForeground });
  });

  it("keeps the same border width enabled and disabled, so the outline never resizes it", async () => {
    const borderWidth = () => StyleSheet.flatten(screen.getByRole("button").props.style).borderWidth;
    const { rerender } = await render(<LoadingButton onPress={jest.fn()} variant="ghost">Save</LoadingButton>);
    const enabled = borderWidth();

    await rerender(<LoadingButton disabled onPress={jest.fn()} variant="ghost">Save</LoadingButton>);

    expect(borderWidth()).toBe(enabled);
  });

  it("recovers after the work rejects and doesn't swallow the rejection", async () => {
    const failure = new Error("boom");
    const realFinally = Promise.prototype.finally;
    let outcome: Promise<unknown> | undefined;
    const spy = jest.spyOn(Promise.prototype, "finally").mockImplementation(function (
      this: Promise<unknown>,
      onFinally,
    ) {
      outcome = realFinally.call(this, onFinally);
      // Jest fails any test with an unhandled rejection, which is what the button
      // leaves behind on purpose. Mark this one handled so it can be asserted on.
      outcome.catch(() => undefined);
      return outcome;
    });
    await render(<LoadingButton onPress={() => Promise.reject(failure)}>Save</LoadingButton>);

    await fireEvent.press(screen.getByRole("button", { name: "Save" }));

    await expect(outcome).rejects.toBe(failure);
    spy.mockRestore();
    await act(async () => undefined);
    expect(screen.queryByTestId("loading-button-spinner")).toBeNull();
    expect(screen.getByRole("button").props.accessibilityState).toMatchObject({ disabled: false });
  });

  it("shows loading from isLoading and doesn't fire", async () => {
    const onPress = jest.fn();
    await render(
      <LoadingButton isLoading onPress={onPress}>
        Save
      </LoadingButton>,
    );

    await fireEvent.press(screen.getByRole("button"));

    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByTestId("loading-button-spinner")).toBeTruthy();
    // No loadingText: the label stays, so the width doesn't jump.
    expect(screen.getByText("Save")).toBeTruthy();
  });

  it("doesn't fire when disabled", async () => {
    const onPress = jest.fn();
    await render(
      <LoadingButton disabled onPress={onPress}>
        Save
      </LoadingButton>,
    );

    await fireEvent.press(screen.getByRole("button"));

    expect(onPress).not.toHaveBeenCalled();
    expect(screen.queryByTestId("loading-button-spinner")).toBeNull();
  });

  it.each(["primary", "secondary", "ghost", "destructive"] as const)(
    "%s meets the minimum touch target",
    async (variant) => {
      await render(
        <LoadingButton onPress={jest.fn()} variant={variant}>
          OK
        </LoadingButton>,
      );

      const style = StyleSheet.flatten(screen.getByRole("button").props.style);
      expect(style.minHeight).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
      expect(style.minWidth).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
    },
  );
});

describe("LoadingButton accessible name while loading", () => {
  it("combines the static label with the loading text", async () => {
    await render(
      <LoadingButton accessibilityLabel="Remove photo 3" isLoading loadingText="Removing..." onPress={jest.fn()}>
        Remove
      </LoadingButton>,
    );
    expect(screen.getByRole("button", { name: "Remove photo 3, Removing..." })).toBeTruthy();
    expect(screen.getByRole("button").props.accessibilityState).toMatchObject({ busy: true });
  });

  it("uses the loading text when there is no static label", async () => {
    await render(
      <LoadingButton isLoading loadingText="Saving..." onPress={jest.fn()}>
        Save
      </LoadingButton>,
    );
    expect(screen.getByRole("button", { name: "Saving..." })).toBeTruthy();
    expect(screen.getByRole("button").props.accessibilityLabel).toBeUndefined();
  });

  it("keeps the static label when there is no loading text", async () => {
    await render(
      <LoadingButton accessibilityLabel="Remove photo 3" isLoading onPress={jest.fn()}>
        Remove
      </LoadingButton>,
    );
    expect(screen.getByRole("button", { name: "Remove photo 3" })).toBeTruthy();
  });

  it("keeps the static label when not loading", async () => {
    await render(
      <LoadingButton accessibilityLabel="Remove photo 3" loadingText="Removing..." onPress={jest.fn()}>
        Remove
      </LoadingButton>,
    );
    expect(screen.getByRole("button", { name: "Remove photo 3" })).toBeTruthy();
  });

  it("outlines the secondary button in a colour that can be seen against the background", async () => {
    await render(<LoadingButton onPress={jest.fn()} variant="secondary">Save</LoadingButton>);

    const style = StyleSheet.flatten(screen.getByRole("button", { name: "Save" }).props.style);
    expect(style.borderColor).toBe(lightColors.inputBorder);
  });
});
