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
  it("drops the waiting request, and lists the recipes as anyone sees them with no error", async () => {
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

    await waitFor(() => expect(server.listTokens().length).toBeGreaterThan(asked));
    expect(session.getState()).toMatchObject({ status: "signedOut", endedByServer: true });
    expect(server.listTokens().slice(asked)).toEqual([null]);
    expect(await screen.findByText("Tomato soup")).toBeTruthy();
    expect(screen.queryByText(/Last cooked/)).toBeNull();
    expect(screen.queryByText("Can't load recipes")).toBeNull();
  });
});
