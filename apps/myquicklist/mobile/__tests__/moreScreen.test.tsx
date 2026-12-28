import { SessionProvider, type MobileSession } from "@platform/mobile";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import MoreScreen from "../src/features/more/MoreScreen";

// useSyncExternalStore needs the same state object back until it changes.
const SIGNED_IN = { status: "signedIn", email: "a@example.com", sessionId: "s" };

describe("MoreScreen", () => {
  it("signs out", async () => {
    const signOut = jest.fn(() => Promise.resolve());
    const session = {
      start: async () => {},
      signOut,
      getState: () => SIGNED_IN,
      subscribe: () => () => {},
    } as unknown as MobileSession;
    await render(
      <SessionProvider session={session}>
        <MoreScreen />
      </SessionProvider>,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
  });
});
