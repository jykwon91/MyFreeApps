import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { useState } from "react";
import { AccessibilityInfo, Pressable, StyleSheet, Text } from "react-native";
import { type IKeyboardState, useKeyboardState } from "react-native-keyboard-controller";
import ToastProvider from "../components/ToastProvider";
import { useToast } from "../hooks/useToast";
import { useToastBottomInset } from "../hooks/useToastBottomInset";
import { spacing } from "../theme/spacing";

function Sender() {
  const { showToast } = useToast();
  return (
    <Pressable onPress={() => showToast("Deleted.")}>
      <Text>Send</Text>
    </Pressable>
  );
}

function Dismisser({ message }: { message: string }) {
  const { showToast, dismissToast } = useToast();
  return (
    <>
      <Pressable onPress={() => showToast("Deleted.")}>
        <Text>Send</Text>
      </Pressable>
      <Pressable onPress={() => showToast("Another thing.")}>
        <Text>Send other</Text>
      </Pressable>
      <Pressable onPress={() => dismissToast(message)}>
        <Text>Dismiss</Text>
      </Pressable>
    </>
  );
}

function VisualSender() {
  const { showVisualToast } = useToast();
  return (
    <Pressable onPress={() => showVisualToast("Add a title.", "error")}>
      <Text>Send visual</Text>
    </Pressable>
  );
}

function ScreenThatLeaves() {
  const [isOpen, setIsOpen] = useState(true);
  return isOpen ? <Sender /> : <Pressable onPress={() => setIsOpen(true)} />;
}

describe("ToastProvider", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("dismisses a toast that is still showing the message, and leaves one that replaced it", async () => {
    await render(
      <ToastProvider bottomOffset={80}>
        <Dismisser message="Deleted." />
      </ToastProvider>,
    );
    await fireEvent.press(screen.getByText("Send"));
    expect(screen.getByText("Deleted.")).toBeTruthy();
    await fireEvent.press(screen.getByText("Dismiss"));
    expect(screen.queryByText("Deleted.")).toBeNull();

    await fireEvent.press(screen.getByText("Send"));
    await fireEvent.press(screen.getByText("Send other"));
    await fireEvent.press(screen.getByText("Dismiss"));
    expect(screen.getByText("Another thing.")).toBeTruthy();
  });

  it("shows a visual toast without announcing it or offering it to a screen reader", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    announce.mockClear();
    await render(
      <ToastProvider bottomOffset={80}>
        <VisualSender />
      </ToastProvider>,
    );
    await fireEvent.press(screen.getByText("Send visual"));

    expect(screen.getByText("Add a title.", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByText("Add a title.")).toBeNull();
    expect(screen.queryAllByRole("alert", { includeHiddenElements: true })).toHaveLength(0);
    expect(announce).not.toHaveBeenCalled();
  });

  it("keeps showing a message after the screen that sent it is gone", async () => {
    const { rerender } = await render(
      <ToastProvider bottomOffset={80}>
        <ScreenThatLeaves />
      </ToastProvider>,
    );
    await fireEvent.press(screen.getByText("Send"));

    await rerender(
      <ToastProvider bottomOffset={80}>
        <Text>Another screen</Text>
      </ToastProvider>,
    );

    expect(screen.getByRole("alert", { name: "Deleted." })).toBeTruthy();
  });

  it("starts its timer again when the same thing is said twice", async () => {
    await render(
      <ToastProvider bottomOffset={80}>
        <Sender />
      </ToastProvider>,
    );
    await fireEvent.press(screen.getByText("Send"));
    await act(async () => {
      jest.advanceTimersByTime(3000);
    });
    await fireEvent.press(screen.getByText("Send"));
    await act(async () => {
      jest.advanceTimersByTime(3000);
    });
    expect(screen.getByRole("alert", { name: "Deleted." })).toBeTruthy();
  });

  it("goes away by itself", async () => {
    await render(
      <ToastProvider bottomOffset={80}>
        <Sender />
      </ToastProvider>,
    );
    await fireEvent.press(screen.getByText("Send"));
    await act(async () => {
      jest.advanceTimersByTime(10_000);
    });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  // The keyboard controller measures from the bottom of the screen, nav bar included, which is where the toast is
  // placed from: Android draws edge to edge, and React Native's own keyboard height left the nav bar out.
  it("sits above the keyboard while it's up, and back above the tab bar after", async () => {
    let keyboard: IKeyboardState = { height: 0, isVisible: false, duration: 0, timestamp: 0, target: -1, type: "default", appearance: "light" };
    const mockedState = jest.mocked(useKeyboardState);
    const libraryMock = mockedState.getMockImplementation();
    mockedState.mockImplementation(((select: (state: IKeyboardState) => unknown) => select(keyboard)) as typeof useKeyboardState);
    // A new element each time, so a rerender reads the keyboard again.
    const toaster = () => (
      <ToastProvider bottomOffset={80}>
        <Sender />
      </ToastProvider>
    );
    try {
      const tree = await render(toaster());
      await fireEvent.press(screen.getByText("Send"));
      // The message is the alert; the box placing it holds it.
      const bottom = () => StyleSheet.flatten(screen.getByRole("alert").parent?.props.style).bottom;
      expect(bottom()).toBe(80);

      keyboard = { ...keyboard, height: 336, isVisible: true };
      await act(async () => tree.rerender(toaster()));
      expect(bottom()).toBe(336 + spacing.md);

      // A hidden keyboard can keep its last height; only a visible one moves the toast.
      keyboard = { ...keyboard, isVisible: false };
      await act(async () => tree.rerender(toaster()));
      expect(bottom()).toBe(80);
    } finally {
      mockedState.mockImplementation(libraryMock);
    }
  });

  it("fails loudly without a provider", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    await expect(render(<Sender />)).rejects.toThrow("needs a ToastProvider");
  });
  it("shows an action with the message, and drops it with the next toast", async () => {
    const onUndo = jest.fn();
    function ActionSender() {
      const { showToast } = useToast();
      return (
        <>
          <Pressable onPress={() => showToast("Dismissed.", "success", { label: "Undo", onPress: onUndo })}>
            <Text>Dismiss it</Text>
          </Pressable>
          <Pressable onPress={() => showToast("Saved")}>
            <Text>Save it</Text>
          </Pressable>
        </>
      );
    }
    await render(
      <ToastProvider bottomOffset={0}>
        <ActionSender />
      </ToastProvider>,
    );

    await fireEvent.press(screen.getByText("Dismiss it"));
    await fireEvent.press(screen.getByRole("button", { name: "Undo" }));
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert", { name: "Dismissed." })).toBeNull();

    await fireEvent.press(screen.getByText("Dismiss it"));
    await fireEvent.press(screen.getByText("Save it"));
    expect(screen.getByRole("alert", { name: "Saved" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("tells an action's onDismiss when another toast replaces it or dismissToast hides it, and not when it's pressed", async () => {
    const unused = jest.fn();
    function UndoSender() {
      const { showToast, dismissToast } = useToast();
      return (
        <>
          <Pressable onPress={() => showToast("Deleted.", "success", { label: "Undo", onPress: jest.fn(), onDismiss: unused })}>
            <Text>Delete</Text>
          </Pressable>
          <Pressable onPress={() => showToast("Saved")}>
            <Text>Save</Text>
          </Pressable>
          <Pressable onPress={() => dismissToast("Deleted.")}>
            <Text>Leave</Text>
          </Pressable>
        </>
      );
    }
    await render(
      <ToastProvider bottomOffset={0}>
        <UndoSender />
      </ToastProvider>,
    );
    await fireEvent.press(screen.getByText("Delete"));
    await fireEvent.press(screen.getByText("Save"));
    expect(unused).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByText("Delete"));
    await fireEvent.press(screen.getByText("Leave"));
    expect(unused).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert", { name: "Deleted." })).toBeNull();

    await fireEvent.press(screen.getByText("Delete"));
    await fireEvent.press(screen.getByRole("button", { name: "Undo" }));
    await act(async () => {
      jest.advanceTimersByTime(10_000);
    });
    expect(unused).toHaveBeenCalledTimes(2);
  });

  it("sits above a screen's pinned bar while the screen asks, and back in its usual place after", async () => {
    function PinnedBarScreen({ isShowing }: { isShowing: boolean }) {
      useToastBottomInset(120, isShowing);
      return <Sender />;
    }
    const tree = await render(
      <ToastProvider bottomOffset={80}>
        <PinnedBarScreen isShowing />
      </ToastProvider>,
    );
    await fireEvent.press(screen.getByText("Send"));
    const bottom = () => StyleSheet.flatten(screen.getByRole("alert").parent?.props.style).bottom;
    expect(bottom()).toBe(200);

    await tree.rerender(
      <ToastProvider bottomOffset={80}>
        <PinnedBarScreen isShowing={false} />
      </ToastProvider>,
    );
    expect(bottom()).toBe(80);
  });

  it("tells an action's onDismiss once, even when that handler shows a toast of its own", async () => {
    const unused = jest.fn();
    function ChainedSender() {
      const { showToast } = useToast();
      // The handler itself shows a toast, which replaces the one it was told about.
      const onDismiss = () => {
        unused();
        showToast("Deleted for good.", "error");
      };
      return (
        <Pressable onPress={() => showToast("Deleted.", "success", { label: "Undo", onPress: jest.fn(), onDismiss })}>
          <Text>Delete</Text>
        </Pressable>
      );
    }
    await render(
      <ToastProvider bottomOffset={0}>
        <ChainedSender />
      </ToastProvider>,
    );
    await fireEvent.press(screen.getByText("Delete"));
    await fireEvent.press(screen.getByRole("button", { name: "Dismiss notification" }));
    expect(unused).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("alert", { name: "Deleted for good." })).toBeTruthy();

    await fireEvent.press(screen.getByText("Delete"));
    await act(async () => {
      jest.advanceTimersByTime(6000);
    });
    expect(unused).toHaveBeenCalledTimes(2);
  });

  it("keeps each screen's lift its own: the last one showing applies, and the one before comes back after", async () => {
    function Bar({ points }: { points: number }) {
      useToastBottomInset(points, true);
      return null;
    }
    const tree = (second: boolean) => (
      <ToastProvider bottomOffset={80}>
        <Bar points={120} />
        {second ? <Bar points={40} /> : null}
        <Sender />
      </ToastProvider>
    );
    const rendered = await render(tree(true));
    await fireEvent.press(screen.getByText("Send"));
    const bottom = () => StyleSheet.flatten(screen.getByRole("alert").parent?.props.style).bottom;
    expect(bottom()).toBe(120);

    await rendered.rerender(tree(false));
    expect(bottom()).toBe(200);
  });
});
