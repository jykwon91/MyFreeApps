import "@platform/mobile/test-support/reactNativeFormData";
import { baseApi } from "@platform/core/store/baseApi";
import { ToastProvider } from "@platform/mobile";
import { resetFakeFiles } from "@platform/mobile/test-support/fakeFileSystem";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { storedItems } from "@platform/mobile/test-support/memorySecureStore";
import { storeSession, tokens } from "@platform/mobile/test-support/storedSession";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import * as DocumentPicker from "expo-document-picker";
import type { ReactNode } from "react";
import { Provider } from "react-redux";
import { useConnectionsImport } from "../src/features/connections/useConnectionsImport";
import { store } from "../src/lib/store";
import { heldReplies } from "../test-support/heldReplies";
import { pickerHeldOpen } from "../test-support/pickerHeldOpen";

jest.mock("expo-secure-store", () => jest.requireActual("@platform/mobile/test-support/memorySecureStore"));
jest.mock("expo-application", () => jest.requireActual("@platform/mobile/test-support/fakeApplication"));
jest.mock("expo-device", () => ({ deviceName: "Test Phone", modelName: "iPhone" }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));

const picker = jest.mocked(DocumentPicker.getDocumentAsync);
const FILE = "file:///cache/Connections.csv";

beforeEach(() => {
  storedItems.clear();
  storeSession();
  jest.clearAllMocks();
  picker.mockReset();
  resetFakeFiles([FILE]);
  store.dispatch(baseApi.util.resetApiState());
});

function Providers({ children }: { children: ReactNode }) {
  return (
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>{children}</ToastProvider>
    </Provider>
  );
}

function pickConnectionsCsv(): void {
  picker.mockResolvedValueOnce({ canceled: false, assets: [{ uri: FILE, name: "Connections.csv", lastModified: 0, mimeType: "text/csv", size: 2048 }] });
}

describe("the hook's own guard against a second start", () => {
  it("sends the waiting file once when it is confirmed twice before the screen redraws", async () => {
    const held = heldReplies();
    const sent = serve({ "POST /auth/mobile/refresh": () => ({ status: 200, data: tokens(1) }), "POST /linkedin-connections/import": held.route });
    const { result } = await renderHook(() => useConnectionsImport({ replacesEarlier: true }), { wrapper: Providers });
    pickConnectionsCsv();
    await act(async () => result.current.pick());

    await act(async () => {
      void result.current.confirm();
      void result.current.confirm();
    });

    await waitFor(() => expect(sent.filter(({ route }) => route === "POST /linkedin-connections/import")).toHaveLength(1));
    await held.answer(0, { status: 200, data: { imported: 1, skipped: 0 } });
  });

  it("opens the picker once when asked twice before the screen redraws", async () => {
    const { result } = await renderHook(() => useConnectionsImport({ replacesEarlier: true }), { wrapper: Providers });
    const close = pickerHeldOpen(picker, async () => ({ canceled: true, assets: null }));

    await act(async () => {
      void result.current.pick();
      void result.current.pick();
    });

    expect(picker).toHaveBeenCalledTimes(1);
    await close();
  });

  it("goes by whether there is an earlier import when the picker closes, not when it opened", async () => {
    const held = heldReplies();
    const sent = serve({ "POST /auth/mobile/refresh": () => ({ status: 200, data: tokens(1) }), "POST /linkedin-connections/import": held.route });
    const { result, rerender } = await renderHook((props: { replacesEarlier: boolean }) => useConnectionsImport(props), { wrapper: Providers, initialProps: { replacesEarlier: false } });
    const close = pickerHeldOpen(picker, async () => ({ canceled: false, assets: [{ uri: FILE, name: "Connections.csv", lastModified: 0, mimeType: "text/csv", size: 2048 }] }));
    await act(async () => {
      void result.current.pick();
    });

    await rerender({ replacesEarlier: true });
    await close();

    expect(result.current.step.kind).toBe("ready");
    expect(sent.filter(({ route }) => route === "POST /linkedin-connections/import")).toHaveLength(0);
  });
});
