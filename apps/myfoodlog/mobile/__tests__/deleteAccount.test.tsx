import { SessionProvider, type MobileSession } from "@platform/mobile";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { clearNudgeForSignOut } from "../src/services/nudge/nudgeService";
import DeleteAccountRoute from "../app/(app)/delete-account";
import { renderScreen, resetScreenStore } from "./support/renderScreen";

jest.mock("../src/services/nudge/nudgeService", () => ({ clearNudgeForSignOut: jest.fn() }));
jest.mock("expo-router", () => ({ Stack: { Screen: () => null } }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);

const ALICE = "a@example.com";
const SIGNED_IN = { status: "signedIn", email: ALICE, sessionId: "s" };
const accountDeleted = jest.fn();
const SESSION = { start: async () => {}, accountDeleted, getState: () => SIGNED_IN, subscribe: () => () => {} } as unknown as MobileSession;

afterEach(() => {
  resetScreenStore();
  jest.clearAllMocks();
});

describe("the Delete account screen", () => {
  it("warns about what is lost and deletes the account once it is confirmed", async () => {
    serve({
      "GET /auth/totp/status": () => ({ status: 200, data: { enabled: false } }),
      "DELETE /users/me": () => ({ status: 204 }),
    });
    await renderScreen(
      <SessionProvider session={SESSION}>
        <DeleteAccountRoute />
      </SessionProvider>,
    );
    await waitFor(() => expect(screen.queryByTestId("two-factor-skeleton")).toBeNull());
    expect(screen.getByText(/permanently deletes your MyFoodLog account/)).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId("delete-account-email"), ALICE);
    await fireEvent.changeText(screen.getByTestId("delete-account-password"), "pw");
    await fireEvent.press(screen.getByTestId("delete-account-submit"));
    await waitFor(() => expect(accountDeleted).toHaveBeenCalledWith("confirmed"));
  });

  it("still deletes the account when the reminder can't be taken down", async () => {
    jest.mocked(clearNudgeForSignOut).mockRejectedValueOnce(new Error("secure store locked"));
    serve({
      "GET /auth/totp/status": () => ({ status: 200, data: { enabled: false } }),
      "DELETE /users/me": () => ({ status: 204 }),
    });
    await renderScreen(
      <SessionProvider session={SESSION}>
        <DeleteAccountRoute />
      </SessionProvider>,
    );
    await waitFor(() => expect(screen.queryByTestId("two-factor-skeleton")).toBeNull());

    await fireEvent.changeText(screen.getByTestId("delete-account-email"), ALICE);
    await fireEvent.changeText(screen.getByTestId("delete-account-password"), "pw");
    await fireEvent.press(screen.getByTestId("delete-account-submit"));

    await waitFor(() => expect(accountDeleted).toHaveBeenCalledWith("confirmed"));
    expect(clearNudgeForSignOut).toHaveBeenCalledTimes(1);
  });
});
