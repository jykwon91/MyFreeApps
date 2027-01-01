import "@platform/mobile/test-support/reactNativeFormData";
import type { SignedLeaseDetail } from "@mybookkeeper/api-client/types/lease/signed-lease-detail";
import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { ToastProvider } from "@platform/mobile";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { AxiosAdapter, AxiosRequestConfig } from "axios";
import * as DocumentPicker from "expo-document-picker";
import { router } from "expo-router";
import { Alert, type AlertButton } from "react-native";
import { Provider } from "react-redux";
import LeasesScreen from "../src/features/leases/LeasesScreen";
import { workspaceChosen } from "../src/features/workspace/workspaceSlice";
import { session } from "../src/lib/session";
import { store } from "../src/lib/store";
import { aLease } from "../test-support/aLease";
import { formParts, formValue } from "../test-support/applicantsServer";
import { File, resetFakeFiles } from "@platform/mobile/test-support/fakeFileSystem";

jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("expo-router", () => ({ useIsFocused: () => false, useFocusEffect: () => undefined, router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) } }));
jest.mock("expo-sharing", () => ({ shareAsync: jest.fn() }));
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));
jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: jest.fn(), launchCameraAsync: jest.fn(), requestCameraPermissionsAsync: jest.fn() }));
jest.mock("expo-image-manipulator", () => ({ SaveFormat: { JPEG: "jpeg" }, ImageManipulator: { manipulate: jest.fn() } }));
jest.mock("expo-local-authentication", () => ({ SecurityLevel: { NONE: 0 }, authenticateAsync: jest.fn(), getEnrolledLevelAsync: jest.fn() }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("react-native/Libraries/Modal/Modal", () => ({
  __esModule: true,
  default: ({ visible, children }: { visible: boolean; children: unknown }) => (visible ? children : null),
}));

const originalAdapter = api.defaults.adapter;

interface FakeServer {
  leases: SignedLeaseDetail[];
  role: string;
  /** The status the next delete answers with; the lease is removed only when it is 204. */
  deleteStatus: number;
  /** The server deletes the lease, then the answer is lost. */
  deleteThenFails: boolean;
  writes: AxiosRequestConfig[];
}

function startServer(leases: SignedLeaseDetail[]): FakeServer {
  const server: FakeServer = { leases, role: "owner", deleteStatus: 204, deleteThenFails: false, writes: [] };
  const adapter: AxiosAdapter = (config) => {
    const respond = (data: unknown, status = 200) => {
      const response = { data, status, statusText: "", headers: {}, config };
      if (status < 300) return Promise.resolve(response);
      return Promise.reject(Object.assign(new Error("failed"), { isAxiosError: true, config, response }));
    };
    const method = (config.method ?? "get").toLowerCase();
    if (config.url === "/organizations") return respond([{ id: "w1", name: "Mine", org_role: server.role }]);
    if (config.url === "/signed-leases") {
      const items = server.leases.map((lease) => ({ ...lease, template_ids: [] }));
      return respond({ items, total: items.length, has_more: false });
    }
    const row = /^\/signed-leases\/([^/]+)$/.exec(config.url ?? "");
    if (row && method === "get") {
      const lease = server.leases.find((candidate) => candidate.id === row[1]);
      return lease ? respond(lease) : respond({ detail: "Lease not found" }, 404);
    }
    if (row && method === "delete") {
      server.writes.push(config);
      if (server.deleteThenFails) {
        server.leases = server.leases.filter((lease) => lease.id !== row[1]);
        return respond({ detail: "boom" }, 500);
      }
      if (server.deleteStatus !== 204) return respond({ detail: "nope" }, server.deleteStatus);
      server.leases = server.leases.filter((lease) => lease.id !== row[1]);
      return respond(null, 204);
    }
    if (/\/attachments$/.test(config.url ?? "") && method === "post") {
      server.writes.push(config);
      return respond({ id: "f1", filename: "paper.pdf", kind: "signed_lease" }, 201);
    }
    return respond({ detail: "Not found" }, 404);
  };
  api.defaults.adapter = adapter;
  return server;
}

const DANA = aLease({ id: "l1", applicant_legal_name: "Dana Reed", generated_at: "2026-02-01T12:00:00Z", signed_at: "2026-02-10T12:00:00Z" });
const SAM = aLease({ id: "l2", applicant_id: "a2", applicant_legal_name: "Sam Lee", kind: "generated", status: "sent", generated_at: "2026-03-05T12:00:00Z" });
const NEW = aLease({ id: "l3", applicant_id: "a3", applicant_legal_name: "Kim Park", status: "draft" });
const DELETE_DANA = { name: "Delete lease for Dana Reed" };
const ADD_FILES_DANA = { name: "Add files to lease for Dana Reed" };

async function renderList() {
  await render(
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>
        <LeasesScreen />
      </ToastProvider>
    </Provider>,
  );
}

function confirmAlert() {
  const buttons: AlertButton[] = jest.mocked(Alert.alert).mock.calls[0]?.[2] ?? [];
  return act(async () => buttons[1].onPress?.());
}

describe("the lease list's row actions", () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await session.tokenStore.set("token");
    store.dispatch(baseApi.util.resetApiState());
    store.dispatch(workspaceChosen("w1"));
    resetFakeFiles();
  });

  afterEach(() => {
    api.defaults.adapter = originalAdapter;
    jest.restoreAllMocks();
  });

  describe("the dates", () => {
    it("shows when each lease was made and signed, on the rows that have them, as the website's Generated and Signed columns do", async () => {
      startServer([DANA, SAM, NEW]);
      await renderList();
      expect(await screen.findByText("Made February 1, 2026 · Signed February 10, 2026")).toBeTruthy();
      expect(screen.getByText("Made March 5, 2026")).toBeTruthy();
      expect(screen.getByText("Kim Park")).toBeTruthy();
      expect(screen.queryByText(/Signed .*Made|Made .*Made/)).toBeNull();
    });

    it("reads the dates out with the rest of the row", async () => {
      startServer([DANA]);
      await renderList();
      expect(await screen.findByLabelText(/Dana Reed, .*, Made February 1, 2026 · Signed February 10, 2026$/)).toBeTruthy();
    });
  });

  describe("who sees them", () => {
    it("offers add files and delete for each row to someone who can edit", async () => {
      startServer([DANA, SAM]);
      await renderList();
      expect(await screen.findByRole("button", ADD_FILES_DANA)).toBeTruthy();
      expect(screen.getByRole("button", DELETE_DANA)).toBeTruthy();
      expect(screen.getByRole("button", { name: "Delete lease for Sam Lee" })).toBeTruthy();
    });

    it("offers a viewer neither, and still opens the lease", async () => {
      const server = startServer([DANA]);
      server.role = "viewer";
      await renderList();
      await screen.findByText("Dana Reed");
      expect(screen.queryByRole("button", ADD_FILES_DANA)).toBeNull();
      expect(screen.queryByRole("button", DELETE_DANA)).toBeNull();
      await fireEvent.press(screen.getByText("Dana Reed"));
      expect(router.push).toHaveBeenCalledWith("/leases/l1");
    });

    it("opens the lease only from the row itself, never from its buttons", async () => {
      startServer([DANA]);
      await renderList();
      await fireEvent.press(await screen.findByRole("button", ADD_FILES_DANA));
      expect(router.push).not.toHaveBeenCalled();
    });
  });

  describe("deleting", () => {
    it("asks first, naming the tenant, and sends nothing until I confirm", async () => {
      const server = startServer([DANA]);
      await renderList();
      await fireEvent.press(await screen.findByRole("button", DELETE_DANA));
      const [title, body, buttons] = jest.mocked(Alert.alert).mock.calls[0];
      expect(title).toBe("Delete this lease for Dana Reed?");
      expect(body).toBe("Their signed copy and all attached files go too. This can't be undone.");
      expect((buttons ?? [])[1].style).toBe("destructive");
      expect(server.writes).toHaveLength(0);
    });

    it("deletes that lease only, drops its row and says so, staying on the list", async () => {
      const server = startServer([DANA, SAM]);
      await renderList();
      await fireEvent.press(await screen.findByRole("button", DELETE_DANA));
      await confirmAlert();

      expect(server.writes[0].url).toBe("/signed-leases/l1");
      expect(await screen.findByText("Lease deleted.")).toBeTruthy();
      await waitFor(() => expect(screen.queryByText("Dana Reed")).toBeNull());
      expect(screen.getByText("Sam Lee")).toBeTruthy();
      expect(router.back).not.toHaveBeenCalled();
      expect(router.replace).not.toHaveBeenCalled();
    });

    it("deletes the lease of the row I pressed, not another", async () => {
      const server = startServer([DANA, SAM]);
      await renderList();
      await fireEvent.press(await screen.findByRole("button", { name: "Delete lease for Sam Lee" }));
      expect(jest.mocked(Alert.alert).mock.calls[0][0]).toBe("Delete this lease for Sam Lee?");
      await confirmAlert();
      await screen.findByText("Lease deleted.");
      expect(server.writes.map((write) => write.url)).toEqual(["/signed-leases/l2"]);
      expect(screen.getByText("Dana Reed")).toBeTruthy();
    });

    it("shows it's deleting on that row, and ignores a second tap", async () => {
      const server = startServer([DANA]);
      let release: () => void = () => undefined;
      const answered = api.defaults.adapter as AxiosAdapter;
      api.defaults.adapter = (config) => (config.method === "delete" ? new Promise((resolve) => (release = () => resolve(answered(config)))) : answered(config));
      await renderList();
      await fireEvent.press(await screen.findByRole("button", DELETE_DANA));
      await confirmAlert();
      expect(await screen.findByTestId("lease-row-deleting")).toBeTruthy();
      expect(screen.getByRole("button", DELETE_DANA).props.accessibilityState).toMatchObject({ busy: true, disabled: true });
      await fireEvent.press(screen.getByRole("button", DELETE_DANA));
      expect(jest.mocked(Alert.alert)).toHaveBeenCalledTimes(1);
      await act(async () => release());
      await screen.findByText("Lease deleted.");
      expect(server.writes).toHaveLength(1);
    });

    it("keeps the lease and says why when the server refuses", async () => {
      const server = startServer([DANA]);
      server.deleteStatus = 403;
      await renderList();
      await fireEvent.press(await screen.findByRole("button", DELETE_DANA));
      await confirmAlert();
      expect(await screen.findByText("You have view-only access.")).toBeTruthy();
      expect(screen.getByText("Dana Reed")).toBeTruthy();
    });

    it("counts it as deleted when the server did it but the answer was an error", async () => {
      const server = startServer([DANA]);
      server.deleteThenFails = true;
      await renderList();
      await fireEvent.press(await screen.findByRole("button", DELETE_DANA));
      await confirmAlert();
      expect(await screen.findByText("Lease deleted.")).toBeTruthy();
      await waitFor(() => expect(screen.queryByText("Dana Reed")).toBeNull());
    });

    it("says nothing changed when it checks and the lease is still there", async () => {
      const server = startServer([DANA]);
      server.deleteStatus = 500;
      await renderList();
      await fireEvent.press(await screen.findByRole("button", DELETE_DANA));
      await confirmAlert();
      expect(await screen.findByText("I couldn't delete this lease. Nothing was changed. Want to try again?")).toBeTruthy();
      expect(screen.getByText("Dana Reed")).toBeTruthy();
    });

    it("doesn't fetch a lease's details for every row just to show the list", async () => {
      const requested: string[] = [];
      startServer([DANA, SAM]);
      const answered = api.defaults.adapter as AxiosAdapter;
      api.defaults.adapter = (config) => {
        requested.push(config.url ?? "");
        return answered(config);
      };
      await renderList();
      await screen.findByText("Sam Lee");
      expect(requested.filter((url) => /^\/signed-leases\/[^/]+$/.test(url))).toEqual([]);
    });
  });

  describe("adding files", () => {
    it("opens the add files sheet for that lease, and sends the file to that lease", async () => {
      const server = startServer([DANA, SAM]);
      const source = new File("cache:/DocumentPicker/paper.pdf");
      source.writeSync("pdf");
      jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValue({ canceled: false, assets: [{ uri: source.uri, name: "paper.pdf", mimeType: "application/pdf" }] } as DocumentPicker.DocumentPickerResult);
      await renderList();
      await fireEvent.press(await screen.findByRole("button", { name: "Add files to lease for Sam Lee" }));
      await fireEvent.press(await screen.findByRole("button", { name: "Choose a file" }));
      await screen.findByText("paper.pdf");
      await fireEvent.press(screen.getByRole("button", { name: "Add file" }));

      expect(await screen.findByText("Added paper.pdf.")).toBeTruthy();
      expect(server.writes[0].url).toBe("/signed-leases/l2/attachments");
      expect(formParts(server.writes[0].data).find((part) => part.fieldName === "file")?.name).toBe("paper.pdf");
      expect(formValue(server.writes[0].data, "kind")).toBe("signed_lease");
      expect(screen.queryByRole("button", { name: "Add file" })).toBeNull();
    });

    it("closes without sending anything when I back out", async () => {
      const server = startServer([DANA]);
      await renderList();
      await fireEvent.press(await screen.findByRole("button", ADD_FILES_DANA));
      await fireEvent.press(await screen.findByRole("button", { name: "Cancel" }));
      await waitFor(() => expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull());
      expect(server.writes).toHaveLength(0);
    });
  });
});
