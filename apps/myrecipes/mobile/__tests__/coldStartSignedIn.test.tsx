import { storeSession } from "@platform/mobile/test-support/storedSession";
import { screen } from "@testing-library/react-native";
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
describe("a cold start for someone signed in", () => {
  it("waits for the sign-in to be renewed, so my recipes come as mine", async () => {
    storeSession();
    const server = recipeListServer();

    await renderApp("/");

    expect(await screen.findByText(/Last cooked/)).toBeTruthy();
    expect(server.listTokens()).toEqual([server.accepted()]);
  });
});
