import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Alert, Pressable, Text } from "react-native";
import { alertButton } from "../../test-support/alertButton";
import ToastProvider from "../components/ToastProvider";
import { useConfirmedRemoval } from "../hooks/useConfirmedRemoval";
import type { RemovalMessages } from "../types/RemovalMessages";
import type { RemovalOptions } from "../types/RemovalOptions";

/** How `askChoice` opens every dialog: Back and a tap outside dismiss it, as its first button. */
const CANCELABLE = { cancelable: true, onDismiss: expect.any(Function) };

const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);

const MESSAGES: RemovalMessages = {
  removeTitle: "Delete this?",
  removeBody: "It can't be undone.",
  remove: "Delete",
  keep: "Keep",
  removed: "Deleted.",
  gone: "Already gone.",
  couldntRemove: "Couldn't delete it.",
};

function Remover({ remove, options }: { remove: () => Promise<unknown>; options?: RemovalOptions }) {
  const { isRemoving, confirmRemove } = useConfirmedRemoval(remove, MESSAGES, options);
  return (
    <Pressable accessibilityRole="button" onPress={confirmRemove}>
      <Text>{isRemoving ? "removing" : "idle"}</Text>
    </Pressable>
  );
}

async function show(remove: () => Promise<unknown>, options?: RemovalOptions) {
  await render(
    <ToastProvider bottomOffset={0}>
      <Remover options={options} remove={remove} />
    </ToastProvider>,
  );
  await fireEvent.press(screen.getByRole("button"));
}

// What an RTK Query mutation rejects with once unwrapped.
const notFound = () => Promise.reject({ status: 404, data: { detail: "Not Found" } });

beforeEach(() => alert.mockClear());

describe("useConfirmedRemoval", () => {
  it("asks first, and Keep removes nothing", async () => {
    const remove = jest.fn(() => Promise.resolve());
    await show(remove);

    expect(alert).toHaveBeenCalledWith(MESSAGES.removeTitle, MESSAGES.removeBody, [
      { text: MESSAGES.keep, style: "cancel" },
      { text: MESSAGES.remove, style: "destructive", onPress: expect.any(Function) },
    ], CANCELABLE);
    expect(alertButton(MESSAGES.keep).onPress).toBeUndefined();
    expect(remove).not.toHaveBeenCalled();
  });

  it("removes on confirm, says so, and reports it gone, staying busy while the screen leaves", async () => {
    const onRemoved = jest.fn();
    await show(() => Promise.resolve(), { onRemoved });
    await act(async () => alertButton(MESSAGES.remove).onPress?.());

    expect(screen.getByRole("alert", { name: MESSAGES.removed })).toBeTruthy();
    expect(onRemoved).toHaveBeenCalledTimes(1);
    expect(screen.getByText("removing")).toBeTruthy();
  });

  it("treats a 404 as already gone", async () => {
    const onRemoved = jest.fn();
    await show(notFound, { onRemoved });
    await act(async () => alertButton(MESSAGES.remove).onPress?.());

    expect(screen.getByRole("alert", { name: MESSAGES.gone })).toBeTruthy();
    expect(onRemoved).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["no answer came back", () => Promise.reject({ status: undefined, data: "Network Error" })],
    ["a proxy error gave no reason", () => Promise.reject({ status: 502, data: "<html>Bad Gateway</html>" })],
  ])("doesn't call it a failure when %s: it may have gone, and a retry is safe", async (_case, remove) => {
    const onRemoved = jest.fn();
    await show(remove, { onRemoved });
    await act(async () => alertButton(MESSAGES.remove).onPress?.());

    expect(screen.getByRole("alert", { name: "I didn't get an answer, so I'm not sure that was removed. Trying again is safe." })).toBeTruthy();
    expect(screen.queryByRole("alert", { name: MESSAGES.couldntRemove })).toBeNull();
    expect(onRemoved).not.toHaveBeenCalled();
    expect(screen.getByText("idle")).toBeTruthy();
  });

  it("says when it couldn't remove it, and lets it be tried again", async () => {
    const onRemoved = jest.fn();
    await show(() => Promise.reject({ status: 400, data: { detail: "Bad request" } }), { onRemoved });
    await act(async () => alertButton(MESSAGES.remove).onPress?.());

    expect(screen.getByRole("alert", { name: MESSAGES.couldntRemove })).toBeTruthy();
    expect(onRemoved).not.toHaveBeenCalled();
    expect(screen.getByText("idle")).toBeTruthy();
  });

  it("says nothing when a cache reset calls the removal off, and lets it be tried again", async () => {
    const onRemoved = jest.fn();
    // What RTK Query rejects with when the cache reset of a sign-out or account change aborts the request.
    await show(() => Promise.reject({ name: "AbortError", message: "Aborted" }), { onRemoved });
    await act(async () => alertButton(MESSAGES.remove).onPress?.());

    expect(screen.queryByRole("alert")).toBeNull();
    expect(onRemoved).not.toHaveBeenCalled();
    expect(screen.getByText("idle")).toBeTruthy();
  });

  it("shows the server's refusal instead, and reports it", async () => {
    const onRefused = jest.fn();
    await show(() => Promise.reject(new Error("409")), { refusalMessage: () => "It's still in use.", onRefused });
    await act(async () => alertButton(MESSAGES.remove).onPress?.());

    expect(screen.getByRole("alert", { name: "It's still in use." })).toBeTruthy();
    expect(onRefused).toHaveBeenCalledTimes(1);
  });
});
