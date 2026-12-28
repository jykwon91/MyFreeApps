import { SessionProvider, type MobileSession } from "@platform/mobile";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Alert, Pressable, Text, type AlertButton } from "react-native";
import MoreScreen from "../src/features/more/MoreScreen";
import { useDeferredDelete } from "../src/hooks/useDeferredDelete";
import { renderScreen, resetScreenStore } from "./support/renderScreen";

jest.mock("../src/lib/session", () => jest.requireActual("./support/mockSession").MOCK_SESSION);
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);

// useSyncExternalStore needs the same state object back until it changes.
const SIGNED_IN = { status: "signedIn", email: "a@example.com", sessionId: "s" };
const order: string[] = [];
const signOut = jest.fn(async () => {
  order.push("sign out");
  return { serverReached: true };
});
const SESSION = { start: async () => {}, signOut, getState: () => SIGNED_IN, subscribe: () => () => {} } as unknown as MobileSession;

/** Deletes a note from another tab, so one waits on its Undo. */
function DeleteElsewhere() {
  const { requestDelete } = useDeferredDelete();
  return (
    <Pressable onPress={() => requestDelete("e1")}>
      <Text>Delete a note</Text>
    </Pressable>
  );
}

function pressInAlert(label: string): void {
  const buttons = jest.mocked(Alert.alert).mock.calls.at(-1)?.[2] as AlertButton[];
  buttons.find((button) => button.text === label)?.onPress?.();
}

beforeEach(() => {
  order.length = 0;
  jest.spyOn(Alert, "alert").mockImplementation(() => {});
  serve({
    "DELETE /entries/e1": () => {
      order.push("delete");
      return { status: 204 };
    },
  });
});

afterEach(() => {
  resetScreenStore();
  jest.clearAllMocks();
});

async function showMore(): Promise<void> {
  await renderScreen(
    <SessionProvider session={SESSION}>
      <DeleteElsewhere />
      <MoreScreen />
    </SessionProvider>,
  );
}

describe("MoreScreen", () => {
  it("asks before signing out, and stays signed in on Cancel", async () => {
    await showMore();
    await fireEvent.press(screen.getByRole("button", { name: "Sign out" }));
    expect(Alert.alert).toHaveBeenCalledWith("Sign out of MyQuickList?", expect.any(String), expect.any(Array), expect.anything());
    await act(async () => pressInAlert("Cancel"));
    expect(signOut).not.toHaveBeenCalled();
  });

  it("sends a delete still waiting on its Undo before it signs out", async () => {
    await showMore();
    await fireEvent.press(screen.getByText("Delete a note"));
    await fireEvent.press(screen.getByRole("button", { name: "Sign out" }));
    await act(async () => pressInAlert("Sign out"));
    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
    expect(order).toEqual(["delete", "sign out"]);
  });
});
