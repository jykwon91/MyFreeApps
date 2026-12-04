import { fakeFiles, resetFakeFiles } from "@platform/mobile/test-support/fakeFileSystem";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { PICKER_INBOX } from "@platform/mobile/test-support/pickedOnIos";
import { storeSession, tokens } from "@platform/mobile/test-support/storedSession";
import { act, screen, waitFor } from "@testing-library/react-native";
import { session } from "../src/lib/session";
import { renderApp } from "../test-support/renderApp";

jest.mock("expo-secure-store", () => jest.requireActual("@platform/mobile/test-support/memorySecureStore"));
jest.mock("expo-application", () => jest.requireActual("@platform/mobile/test-support/fakeApplication"));
jest.mock("expo-device", () => ({ deviceName: "Test Phone", modelName: "iPhone" }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

// iOS's copy of a picked document, and Expo's if the app was killed while it was chosen.
const LEFT_BEHIND = [`${PICKER_INBOX}/resume.pdf`, "cache:/DocumentPicker/0f3a.pdf"];

// One app launch per file, as the session reads what is stored once: the signed-in test goes first.
describe("a picked document left on the phone", () => {
  it("goes with the account when it signs out", async () => {
    storeSession();
    serve({
      "POST /auth/mobile/refresh": () => ({ status: 200, data: tokens(1) }),
      "POST /auth/mobile/logout": () => ({ status: 204 }),
      "GET /auth/mobile/sessions": () => ({ status: 200, data: [] }),
      "GET /auth/totp/status": () => ({ status: 200, data: { enabled: false } }),
    });
    await renderApp("/more");
    await screen.findByRole("button", { name: "Delete account" });
    resetFakeFiles(LEFT_BEHIND);

    await act(async () => {
      await session.signOut();
    });
    await waitFor(() => expect(fakeFiles()).toEqual([]));
  });

  it("is removed at launch", async () => {
    resetFakeFiles([...LEFT_BEHIND, "cache:/other/keep.txt"]);
    serve({});
    await renderApp("/sign-in");
    expect(fakeFiles()).toEqual(["cache:/other/keep.txt"]);
  });
});
