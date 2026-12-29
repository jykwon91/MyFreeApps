import { serve } from "@platform/mobile/test-support/fakeServer";
import { fakeFiles, resetFakeFiles } from "@platform/mobile/test-support/fakeFileSystem";
import { storeSession, tokens } from "@platform/mobile/test-support/storedSession";
import { act, render, waitFor } from "@testing-library/react-native";
import RootLayout from "../app/_layout";
import { session } from "../src/lib/session";

jest.mock("expo-secure-store", () => jest.requireActual("@platform/mobile/test-support/memorySecureStore"));
jest.mock("expo-application", () => jest.requireActual("@platform/mobile/test-support/fakeApplication"));
jest.mock("expo-device", () => ({ deviceName: "Test Phone", modelName: "iPhone" }));
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("../src/features/account/RootStack", () => ({ __esModule: true, default: () => null }));

const LEFT_BEHIND = "cache:/exports/myquicklist-export-2026-11-11T09-30-00.json";

// One app launch per file, as the session reads what is stored once: the launch test goes first.
describe("a data export left on the phone", () => {
  it("is removed at launch, in case the app was killed while it was open", async () => {
    storeSession();
    serve({ "POST /auth/mobile/refresh": () => ({ status: 200, data: tokens(1) }), "GET /auth/mobile/sessions": () => ({ status: 200, data: [] }) });
    resetFakeFiles([LEFT_BEHIND, "cache:/other/keep.txt"]);
    await render(<RootLayout />);
    expect(fakeFiles()).toEqual(["cache:/other/keep.txt"]);
  });

  it("goes with the account when it signs out", async () => {
    serve({ "POST /auth/mobile/logout": () => ({ status: 204 }) });
    await act(async () => {
      await session.start();
    });
    resetFakeFiles([LEFT_BEHIND]);
    await act(async () => {
      await session.signOut();
    });
    await waitFor(() => expect(fakeFiles()).toEqual([]));
  });
});
