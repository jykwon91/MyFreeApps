import { storeSession } from "@platform/mobile/test-support/storedSession";
import { screen, waitFor } from "@testing-library/react-native";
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

// One app launch per file, as the session reads what is stored once.
describe("a cold start with a sign-in the server has since ended", () => {
  it("drops the request that was waiting for it, and offers sign-in in place of the recipes", async () => {
    storeSession();
    const server = recipeListServer();
    server.endSignIn();

    await renderApp("/");

    expect(await screen.findByText("Sign in to see your recipes")).toBeTruthy();
    await waitFor(() => expect(session.getState()).toMatchObject({ status: "signedOut", endedByServer: true }));
    expect(screen.queryByText("Tomato soup")).toBeNull();
    expect(screen.queryByText("Can't load recipes")).toBeNull();
    expect(server.listTokens()).not.toContain(null);
  });
});
