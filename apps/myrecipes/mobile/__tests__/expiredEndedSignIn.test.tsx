import { act, screen, waitFor } from "@testing-library/react-native";
import { session } from "../src/lib/session";
import { recipeListServer } from "../test-support/recipeListServer";
import { renderApp } from "../test-support/renderApp";

jest.mock("expo-secure-store", () => jest.requireActual("@platform/mobile/test-support/memorySecureStore"));
jest.mock("expo-application", () => jest.requireActual("@platform/mobile/test-support/fakeApplication"));
jest.mock("expo-device", () => ({ deviceName: "Test Phone", modelName: "Pixel" }));
jest.mock("expo-notifications", () => jest.requireActual("../test-support/mockNotifications"));
jest.mock("expo-constants", () => ({ __esModule: true, default: { expoConfig: { version: "1.0.0" } } }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

describe("a sign-in the server has ended by the time the list is asked for again", () => {
  it("drops the waiting request, and offers sign-in in place of the recipes with no error", async () => {
    const server = recipeListServer();
    await renderApp("/");
    await act(async () => {
      await session.signIn({ email: "me@example.com", password: "p" });
    });
    expect(await screen.findByText(/Last cooked/)).toBeTruthy();
    const asked = server.listTokens().length;

    jest.spyOn(Date, "now").mockReturnValue(Date.now() + (server.lifetimeSeconds + 60) * 1000);
    server.endSignIn();
    await act(async () => screen.getByTestId("recipe-list").props.refreshControl.props.onRefresh());

    await waitFor(() => expect(session.getState()).toMatchObject({ status: "signedOut", endedByServer: true }));
    // The phone lists only the signed-in user's own recipes, so nothing is asked for without a sign-in.
    expect(server.listTokens().slice(asked)).not.toContain(null);
    expect(await screen.findByText("Sign in to see your recipes")).toBeTruthy();
    expect(screen.queryByText("Tomato soup")).toBeNull();
    expect(screen.queryByText(/Last cooked/)).toBeNull();
    expect(screen.queryByText("Can't load recipes")).toBeNull();
  });
});
