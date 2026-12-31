import "@platform/mobile/test-support/reactNativeFormData";
import api from "@platform/core/lib/api";
import { integrationsApi } from "@mybookkeeper/api-client/store/integrationsApi";
import { baseApi } from "@platform/core/store/baseApi";
import { onAccountLeft, ToastProvider } from "@platform/mobile";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { AxiosAdapter } from "axios";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Provider } from "react-redux";
import CameraRoute from "../app/(app)/camera";
import {
  AI_PERMISSION_ASK_TITLE,
  AI_PERMISSION_ASKED_AGAIN,
  AI_PERMISSION_DATA_KINDS,
  AI_PERMISSION_FILE,
  AI_PERMISSION_GMAIL_STILL_READ,
  AI_PERMISSION_STOPPED,
  AI_PERMISSION_STOPPED_GMAIL,
  AI_PERMISSION_VERSION,
} from "../src/constants/aiPermission";
import { allowAi, hasAiPermission, stopAi } from "../src/features/aiPermission/aiPermission";
import AiPermissionPanel from "../src/features/aiPermission/AiPermissionPanel";
import { requireAiPermission, whenAiPermitted } from "../src/features/aiPermission/requireAiPermission";
import { drainUploadQueue } from "../src/features/capture/drainUploadQueue";
import { addToQueue, pendingUploads } from "../src/features/capture/uploadQueueFiles";
import { uploadsReset } from "../src/features/capture/uploadsSlice";
import UploadStatus from "../src/features/capture/UploadStatus";
import { workspaceChosen } from "../src/features/workspace/workspaceSlice";
import { session } from "../src/lib/session";
import { store } from "../src/lib/store";
import { Directory, fakeFiles, File, resetFakeFiles } from "@platform/mobile/test-support/fakeFileSystem";

jest.mock("@platform/mobile", () => ({
  ...jest.requireActual("@platform/mobile"),
  onAccountLeft: jest.fn(),
}));
const mockDismissTo = jest.fn();
const mockPush = jest.fn();
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("expo-sharing", () => ({ shareAsync: jest.fn() }));
jest.mock("expo-router", () => ({
  Redirect: () => null,
  router: { dismissTo: (path: string) => mockDismissTo(path), push: (path: string) => mockPush(path) },
}));
jest.mock("expo-camera", () => ({
  CameraView: () => null,
  useCameraPermissions: () => [{ granted: true, canAskAgain: true }, jest.fn()],
}));
jest.mock("../src/features/workspace/useCanWrite", () => ({ useCanWrite: () => true }));

const accountLeft = jest.mocked(onAccountLeft).mock.calls[0]![1];
const originalAdapter = api.defaults.adapter;
const SOURCE = "doc:/source.jpg";
const SIGNED_IN = { status: "signedIn", email: "me@example.com" };

function signedInAs(state: { status: string; email?: string }): void {
  jest.spyOn(session, "getState").mockReturnValue(state as never);
}

function saveAnswer(version: number): void {
  new File("doc:", AI_PERMISSION_FILE).create();
  new File("doc:", AI_PERMISSION_FILE).writeSync(JSON.stringify({ owner: SIGNED_IN.email, version }));
}

function addFile(name: string): void {
  resetFakeFiles([...fakeFiles(), SOURCE]);
  addToQueue("w1", SOURCE, name);
}

function serverCounting(): { count: number } {
  const record = { count: 0 };
  const adapter: AxiosAdapter = (config) => {
    // Only uploads count; the panel also reads which integrations are connected.
    if (config.method === "get") return Promise.resolve({ data: [], status: 200, statusText: "", headers: {}, config });
    record.count += 1;
    if (record.count === 1) stopIfAsked();
    return Promise.resolve({ data: { document_id: "d" }, status: 202, statusText: "", headers: {}, config });
  };
  api.defaults.adapter = adapter;
  return record;
}

let stopIfAsked: () => void = () => {};

function wrapped(ui: React.ReactNode) {
  return (
    <Provider store={store}>
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
        <ToastProvider bottomOffset={0}>{ui}</ToastProvider>
      </SafeAreaProvider>
    </Provider>
  );
}

type ListedIntegration = { provider: string; connected: boolean; last_synced_at: null; needs_reauth: boolean; gmail_label: null };

const listed = (provider: string, over: Partial<ListedIntegration> = {}): ListedIntegration => ({ provider, connected: true, last_synced_at: null, needs_reauth: false, gmail_label: null, ...over });

/** Shows the panel once the integration list has come back, so what it says about Gmail is settled. */
async function showPanelWithIntegrations(integrations: ListedIntegration[]): Promise<void> {
  api.defaults.adapter = (config) => Promise.resolve({ data: integrations, status: 200, statusText: "", headers: {}, config });
  await render(wrapped(<AiPermissionPanel onNotNow={jest.fn()} />));
  await waitFor(() => expect(integrationsApi.endpoints.getIntegrations.select()(store.getState() as never).isSuccess).toBe(true));
}

const drain = () => store.dispatch(drainUploadQueue());

beforeEach(() => {
  resetFakeFiles();
  stopIfAsked = () => {};
  mockDismissTo.mockClear();
  mockPush.mockClear();
  signedInAs(SIGNED_IN);
  session.tokenStore.set("token");
  store.dispatch(baseApi.util.resetApiState());
  store.dispatch(workspaceChosen("w1"));
  store.dispatch(uploadsReset());
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  jest.restoreAllMocks();
});

describe("what counts as permission", () => {
  it("is off until someone says yes, and off again when they stop", () => {
    expect(hasAiPermission()).toBe(false);
    allowAi();
    expect(hasAiPermission()).toBe(true);
    stopAi();
    expect(hasAiPermission()).toBe(false);
  });

  it("doesn't carry over to another person on the same phone", () => {
    allowAi();
    signedInAs({ status: "signedIn", email: "other@example.com" });
    expect(hasAiPermission()).toBe(false);
  });

  it("doesn't count when nobody is signed in", () => {
    allowAi();
    signedInAs({ status: "signedOut" });
    expect(hasAiPermission()).toBe(false);
    expect(() => allowAi()).toThrow();
  });

  it("asks again when what's sent has changed", () => {
    saveAnswer(AI_PERMISSION_VERSION - 1);
    expect(hasAiPermission()).toBe(false);
  });

  it("asks again everyone who said yes to the first list, which covered only documents", () => {
    saveAnswer(1);
    expect(hasAiPermission()).toBe(false);
    expect(AI_PERMISSION_VERSION).toBeGreaterThan(1);
  });

  it("treats an unreadable answer as no", () => {
    new File("doc:", AI_PERMISSION_FILE).create();
    new File("doc:", AI_PERMISSION_FILE).writeSync("not json");
    expect(hasAiPermission()).toBe(false);
  });

  it("is forgotten when the person leaves the account", () => {
    allowAi();
    accountLeft();
    expect(hasAiPermission()).toBe(false);
  });
});

describe("the shared check the gated actions use", () => {
  it("lets the action run with a saved yes, and doesn't open the permission screen", () => {
    allowAi();
    const action = jest.fn();
    whenAiPermitted(action);
    expect(requireAiPermission()).toBe(true);
    expect(action).toHaveBeenCalledTimes(1);
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("runs nothing and opens the permission screen with no answer", () => {
    const action = jest.fn();
    whenAiPermitted(action);
    expect(action).not.toHaveBeenCalled();
    expect(mockPush).toHaveBeenCalledWith("/ai-permission");
  });

  it("runs nothing and opens the permission screen for someone who said yes to the old list", () => {
    saveAnswer(AI_PERMISSION_VERSION - 1);
    expect(requireAiPermission()).toBe(false);
    expect(mockPush).toHaveBeenCalledWith("/ai-permission");
  });
});

describe("leaving the account", () => {
  it("clears everything else and doesn't throw when one step fails", () => {
    allowAi();
    addFile("a.jpg");
    const logged = jest.spyOn(console, "error").mockImplementation(() => {});
    jest.spyOn(Directory.prototype, "delete").mockImplementation(() => {
      throw new Error("locked");
    });
    expect(() => accountLeft()).not.toThrow();
    expect(hasAiPermission()).toBe(false);
    expect(logged).toHaveBeenCalled();
  });
});

describe("sending", () => {
  it("sends nothing without permission, keeps the files and says they're waiting", async () => {
    addFile("a.jpg");
    const server = serverCounting();
    await drain();
    expect(server.count).toBe(0);
    expect(pendingUploads("w1")).toHaveLength(1);
    expect(store.getState().uploads.phase).toBe("waitingForPermission");
  });

  it("sends what was waiting once allowed", async () => {
    addFile("a.jpg");
    const server = serverCounting();
    await drain();
    allowAi();
    await drain();
    expect(server.count).toBe(1);
    expect(pendingUploads("w1")).toHaveLength(0);
  });

  it("stops at the next file when permission is withdrawn mid-queue", async () => {
    const now = jest.spyOn(Date, "now");
    now.mockReturnValueOnce(9).mockReturnValueOnce(10);
    addFile("first.jpg");
    addFile("second.jpg");
    now.mockRestore();
    allowAi();
    stopIfAsked = stopAi;
    const server = serverCounting();
    await drain();
    expect(server.count).toBe(1);
    expect(pendingUploads("w1").map((upload) => upload.name)).toEqual(["second.jpg"]);
    expect(store.getState().uploads.phase).toBe("waitingForPermission");
  });

  it("stops saying files are waiting when there aren't any", async () => {
    addFile("a.jpg");
    await drain();
    store.dispatch(workspaceChosen("w2"));
    await drain();
    expect(store.getState().uploads.phase).toBe("idle");
  });
});

describe("the camera", () => {
  it("asks first, and shows no camera, library or files until allowed", async () => {
    await render(wrapped(<CameraRoute />));
    expect(screen.getByRole("header", { name: AI_PERMISSION_ASK_TITLE })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Library" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Files" })).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "Allow" }));

    expect(await screen.findByRole("button", { name: "Library" })).toBeTruthy();
    expect(hasAiPermission()).toBe(true);
  });

  it("leaves without saving an answer on Not now", async () => {
    await render(wrapped(<CameraRoute />));
    await fireEvent.press(screen.getByRole("button", { name: "Not now" }));
    expect(mockDismissTo).toHaveBeenCalledWith("/money");
    expect(hasAiPermission()).toBe(false);
  });

  it("names who gets what, and links the policy", async () => {
    await render(wrapped(<CameraRoute />));
    expect(screen.getByText(/send your information to Claude, an AI made by Anthropic/)).toBeTruthy();
    expect(screen.getByText(/names, addresses, account details and amounts/)).toBeTruthy();
    await fireEvent.press(screen.getByRole("link", { name: "Read the privacy policy" }));
    expect(mockPush).toHaveBeenCalledWith("/privacy");
  });
});

describe("the panel", () => {
  it("sends waiting files when allowed, then tells the caller", async () => {
    addFile("a.jpg");
    const server = serverCounting();
    const onAllowed = jest.fn();
    await render(wrapped(<AiPermissionPanel onAllowed={onAllowed} onNotNow={jest.fn()} />));
    expect(screen.getByText("1 file is saved on this phone. I'll send it to Claude once you allow it.")).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Allow" }));

    await waitFor(() => expect(server.count).toBe(1));
    expect(onAllowed).toHaveBeenCalled();
  });

  it("says so and sends nothing when the answer can't be saved", async () => {
    addFile("a.jpg");
    const server = serverCounting();
    const onAllowed = jest.fn();
    jest.spyOn(File.prototype, "writeSync").mockImplementation(() => {
      throw new Error("disk full");
    });
    await render(wrapped(<AiPermissionPanel onAllowed={onAllowed} onNotNow={jest.fn()} />));

    await fireEvent.press(screen.getByRole("button", { name: "Allow" }));

    expect(await screen.findByText("I couldn't save that, so nothing was sent. Want to try again?")).toBeTruthy();
    expect(server.count).toBe(0);
    expect(onAllowed).not.toHaveBeenCalled();
  });

  it("can be turned off, and says it doesn't take anything back", async () => {
    allowAi();
    await render(wrapped(<AiPermissionPanel onNotNow={jest.fn()} />));
    expect(screen.getByText(/doesn't take back what I've already sent/)).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Stop sending" }));

    expect(await screen.findByText(AI_PERMISSION_STOPPED)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Allow" })).toBeTruthy();
    expect(hasAiPermission()).toBe(false);
  });

  it("says Gmail is still read daily and links to Integrations, when Gmail is connected and Claude isn't allowed", async () => {
    await showPanelWithIntegrations([listed("gmail")]);
    expect(screen.getByText(AI_PERMISSION_GMAIL_STILL_READ)).toBeTruthy();
    await fireEvent.press(screen.getByRole("link", { name: "Open Integrations" }));
    expect(mockPush).toHaveBeenCalledWith("/integrations");
  });

  it.each([
    ["nothing is connected", []],
    ["only another integration is connected, and Gmail is not", [listed("other"), listed("gmail", { connected: false })]],
    ["Gmail's sign-in has expired, so it can't be read", [listed("gmail", { needs_reauth: true })]],
  ])("says nothing about Gmail when %s", async (_why, integrations) => {
    await showPanelWithIntegrations(integrations);
    expect(screen.queryByText(AI_PERMISSION_GMAIL_STILL_READ)).toBeNull();
  });

  it("says nothing about Gmail while Claude is allowed, because the screen already says what stopping does", async () => {
    allowAi();
    await showPanelWithIntegrations([listed("gmail")]);
    expect(screen.queryByText(AI_PERMISSION_GMAIL_STILL_READ)).toBeNull();
  });

  it("says Gmail is still read when stopping while Gmail is connected", async () => {
    allowAi();
    await showPanelWithIntegrations([listed("gmail")]);
    await fireEvent.press(screen.getByRole("button", { name: "Stop sending" }));
    expect(await screen.findByText(AI_PERMISSION_STOPPED_GMAIL)).toBeTruthy();
  });

  it.each([
    ["Gmail was never connected", []],
    ["Gmail's sign-in has expired", [listed("gmail", { needs_reauth: true })]],
  ])("doesn't mention Gmail when stopping and %s", async (_why, integrations) => {
    allowAi();
    await showPanelWithIntegrations(integrations);
    await fireEvent.press(screen.getByRole("button", { name: "Stop sending" }));
    expect(await screen.findByText(AI_PERMISSION_STOPPED)).toBeTruthy();
    expect(screen.queryByText(AI_PERMISSION_STOPPED_GMAIL)).toBeNull();
  });

  it("says it's still on when turning it off fails", async () => {
    allowAi();
    jest.spyOn(File.prototype, "delete").mockImplementation(() => {
      throw new Error("locked");
    });
    await render(wrapped(<AiPermissionPanel onNotNow={jest.fn()} />));

    await fireEvent.press(screen.getByRole("button", { name: "Stop sending" }));

    expect(await screen.findByText("I couldn't change that, so it's still on. Want to try again?")).toBeTruthy();
    expect(hasAiPermission()).toBe(true);
  });

  it("lists every kind of data it covers, and says savings research and the inquiry form are separate", async () => {
    await render(wrapped(<AiPermissionPanel onNotNow={jest.fn()} />));
    expect(AI_PERMISSION_DATA_KINDS).toHaveLength(5);
    for (const kind of AI_PERMISSION_DATA_KINDS) expect(screen.getByText(`\u2022 ${kind}`)).toBeTruthy();
    expect(screen.getByText(/mortgage statements, insurance policies and utility bills/i)).toBeTruthy();
    expect(screen.getByText(/Lease templates/)).toBeTruthy();
    expect(screen.getByText(/Tax advice/)).toBeTruthy();
    expect(screen.getByText(/subject and text of the email/)).toBeTruthy();
    expect(screen.getByText(/disconnect it in Integrations/)).toBeTruthy();
    expect(screen.getByText(/Savings research is separate: it has its own switch in Savings/)).toBeTruthy();
    expect(screen.getByText(/email addresses and phone numbers removed/)).toBeTruthy();
    expect(screen.queryByText(AI_PERMISSION_ASKED_AGAIN)).toBeNull();
  });

  it("tells someone who said yes to the old list why they are being asked again, until they answer", async () => {
    saveAnswer(AI_PERMISSION_VERSION - 1);
    await render(wrapped(<AiPermissionPanel onNotNow={jest.fn()} />));
    expect(screen.getByText(AI_PERMISSION_ASKED_AGAIN)).toBeTruthy();
    expect(screen.getByRole("header", { name: AI_PERMISSION_ASK_TITLE })).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Allow" }));

    expect(hasAiPermission()).toBe(true);
    expect(screen.queryByText(AI_PERMISSION_ASKED_AGAIN)).toBeNull();
  });
});

describe("waiting files", () => {
  it("shows outside the camera, with a way to review the choice", async () => {
    addFile("a.jpg");
    addFile("b.jpg");
    await drain();
    await render(wrapped(<UploadStatus />));
    expect(screen.getByText("2 files are saved on this phone. I'll send them to Claude once you allow it.")).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Review" }));
    });
    expect(mockPush).toHaveBeenCalledWith("/ai-permission");
  });
});
