import { File, resetFakeFiles } from "@platform/mobile/test-support/fakeFileSystem";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { ACCOUNT_EMAIL, storeSession } from "@platform/mobile/test-support/storedSession";
import { act, screen } from "@testing-library/react-native";
import * as SecureStore from "expo-secure-store";
import { COOK_COPY_MESSAGES } from "../src/constants/cook";
import { session } from "../src/lib/session";
import { renderApp } from "../test-support/renderApp";

// The phone's secure storage answers only when the test lets it. On a cold start Android's can take
// longer than a request takes to fail for want of a connection.
jest.mock("expo-secure-store", () => {
  const store = jest.requireActual("@platform/mobile/test-support/memorySecureStore");
  let unlock = () => {};
  const unlocked = new Promise<void>((resolve) => {
    unlock = resolve;
  });
  return {
    ...store,
    unlock: () => unlock(),
    getItemAsync: async (key: string) => {
      await unlocked;
      return store.getItemAsync(key);
    },
  };
});
jest.mock("expo-application", () => jest.requireActual("@platform/mobile/test-support/fakeApplication"));
jest.mock("expo-device", () => ({ deviceName: "Test Phone", modelName: "Pixel" }));
jest.mock("expo-notifications", () => jest.requireActual("../test-support/mockNotifications"));
jest.mock("expo-constants", () => ({ __esModule: true, default: { expoConfig: { version: "1.0.0" } } }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

const { unlock } = SecureStore as unknown as { unlock: () => void };

const COPY = {
  owner: ACCOUNT_EMAIL,
  recipeId: "r1",
  title: "Tomato soup",
  version: { id: "v1", ingredients: [], steps: [{ id: "s1", position: 0, instruction: "Stir." }] },
  savedAt: 1,
};

function noConnection(): never {
  throw new Error("Network Error");
}

// One app launch per file, as the session reads what is stored once.
describe("a cold start without a connection", () => {
  it("lists the recipes saved for cooking even when the list fails before the session is read", async () => {
    storeSession();
    resetFakeFiles();
    new File("doc:/cook-copies", "r1.json").writeSync(JSON.stringify(COPY));
    serve({ "GET /recipes": noConnection, "POST /auth/mobile/refresh": noConnection });

    await renderApp("/");

    expect(await screen.findByText("Can't load recipes")).toBeTruthy();
    expect(session.getState().status).toBe("restoring");
    await act(async () => unlock());

    expect(await screen.findByRole("header", { name: COOK_COPY_MESSAGES.savedHeading })).toBeTruthy();
    expect(screen.getByRole("button", { name: COOK_COPY_MESSAGES.cookTitle(COPY.title) })).toBeTruthy();
  });
});
