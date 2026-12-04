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

describe("a sign-in that has run out while the app was open", () => {
  it("is renewed before the list is asked for again, so my recipes stay mine", async () => {
    const server = recipeListServer();
    await renderApp("/");
    await act(async () => {
      await session.signIn({ email: "me@example.com", password: "p" });
    });
    expect(await screen.findByText(/Last cooked/)).toBeTruthy();
    const first = server.accepted();
    const asked = server.listTokens().length;

    jest.spyOn(Date, "now").mockReturnValue(Date.now() + (server.lifetimeSeconds + 60) * 1000);
    server.expire();
    await act(async () => screen.getByTestId("recipe-list").props.refreshControl.props.onRefresh());

    await waitFor(() => expect(server.listTokens().length).toBeGreaterThan(asked));
    expect(server.accepted()).not.toBe(first);
    expect(server.listTokens().at(-1)).toBe(server.accepted());
    expect(screen.getByText(/Last cooked/)).toBeTruthy();
  });
});
