import { File, resetFakeFiles } from "@platform/mobile/test-support/fakeFileSystem";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { ACCOUNT_EMAIL, storeSession } from "@platform/mobile/test-support/storedSession";
import { act, screen } from "@testing-library/react-native";
import * as SecureStore from "expo-secure-store";
import { COOK_COPY_MESSAGES } from "../src/constants/cook";
import { session } from "../src/lib/session";
import { renderApp } from "../test-support/renderApp";

// The phone won't give up its secure storage until the test unlocks it, so who's signed in isn't
// known when the list first fails for want of a connection.
jest.mock("expo-secure-store", () => {
  const store = jest.requireActual("@platform/mobile/test-support/memorySecureStore");
  let isLocked = true;
  return {
    ...store,
    unlock: () => {
      isLocked = false;
    },
    getItemAsync: async (key: string) => {
      if (isLocked) throw new Error("The phone is locked");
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
  it("lists the recipes saved for cooking once the session is read, when the list then fails for want of a connection", async () => {
    storeSession();
    resetFakeFiles();
    new File("doc:/cook-copies", "r1.json").writeSync(JSON.stringify(COPY));
    serve({ "GET /recipes": noConnection, "POST /auth/mobile/refresh": noConnection });

    await renderApp("/");

    // Whose recipes to list isn't known until the session is read, so nothing is asked for meanwhile.
    expect(await screen.findByText("Can't open your account yet")).toBeTruthy();
    expect(session.getState().status).toBe("unreadable");
    unlock();
    await act(() => session.retryRestore());

    expect(await screen.findByText("Can't load recipes")).toBeTruthy();
    expect(await screen.findByRole("header", { name: COOK_COPY_MESSAGES.savedHeading })).toBeTruthy();
    expect(screen.getByRole("button", { name: COOK_COPY_MESSAGES.cookTitle(COPY.title) })).toBeTruthy();
  });
});
