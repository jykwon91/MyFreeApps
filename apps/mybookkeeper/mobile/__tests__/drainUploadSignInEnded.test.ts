import "@platform/mobile/test-support/reactNativeFormData";
import { _resetSessionRefreshForTests } from "@platform/core/lib/session-refresh";
import { accessTokenLasting } from "@platform/mobile/test-support/accessTokenLasting";
import { fakeFiles, resetFakeFiles } from "@platform/mobile/test-support/fakeFileSystem";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { storedItems } from "@platform/mobile/test-support/memorySecureStore";
import { ACCOUNT_EMAIL, tokens } from "@platform/mobile/test-support/storedSession";
import type { FakeReply } from "@platform/mobile/test-support/types/FakeReply";
import { waitFor } from "@testing-library/react-native";
import { CanceledError } from "axios";
import { drainUploadQueue } from "../src/features/capture/drainUploadQueue";
import { addToQueue, clearUploadQueue, pendingUploads } from "../src/features/capture/uploadQueueFiles";
import { uploadsReset } from "../src/features/capture/uploadsSlice";
import { workspaceChosen } from "../src/features/workspace/workspaceSlice";
import { session } from "../src/lib/session";
import { store } from "../src/lib/store";

jest.mock("expo-secure-store", () => jest.requireActual("@platform/mobile/test-support/memorySecureStore"));
jest.mock("expo-application", () => jest.requireActual("@platform/mobile/test-support/fakeApplication"));
jest.mock("expo-device", () => ({ deviceName: "Test Phone", modelName: "Pixel" }));
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("expo-sharing", () => ({ shareAsync: jest.fn() }));
jest.mock("../src/features/aiPermission/aiPermission", () => ({
  ...jest.requireActual("../src/features/aiPermission/aiPermission"),
  hasAiPermission: () => true,
}));

const SOURCE = "doc:/source.jpg";
const LIFETIME_MS = 30 * 60 * 1000;
const UPLOAD = "POST /documents/upload";
const realNow = Date.now.bind(Date);
let later = 0;

const signedInReply = (): FakeReply => ({
  status: 200,
  data: { ...tokens(1), access_token: accessTokenLasting(LIFETIME_MS / 1000, "a1") },
});

/** The backend, with a sign-in it refuses to renew. */
function backend(upload: () => FakeReply = () => ({ status: 202, data: { document_id: "d", batch_id: null } })) {
  const sent = serve({
    "POST /auth/mobile/login": signedInReply,
    "POST /auth/mobile/logout": () => ({ status: 204 }),
    "POST /auth/mobile/refresh": () => ({ status: 401, data: { detail: "refresh_invalid" } }),
    [UPLOAD]: upload,
  });
  const count = (route: string) => sent.filter((request) => request.route === route).length;
  return { uploads: () => count(UPLOAD), refreshes: () => count("POST /auth/mobile/refresh") };
}

const signIn = () => session.signIn({ email: ACCOUNT_EMAIL, password: "p" });

function addFile(name: string): void {
  // The queue is in the order of the time in each file's name, so no two are added in the same millisecond.
  later += 1;
  resetFakeFiles([...fakeFiles(), SOURCE]);
  addToQueue("w1", SOURCE, name);
}

const waitingNames = () => pendingUploads("w1").map((upload) => upload.name);

beforeEach(async () => {
  later = 0;
  storedItems.clear();
  resetFakeFiles();
  _resetSessionRefreshForTests();
  jest.spyOn(Date, "now").mockImplementation(() => realNow() + later);
  backend();
  await session.start();
  await signIn();
  store.dispatch(workspaceChosen("w1"));
  store.dispatch(uploadsReset());
});

afterEach(async () => {
  clearUploadQueue();
  await session.signOut();
  jest.restoreAllMocks();
});

describe("an upload whose sign-in the server ends", () => {
  it.each([["one file"], ["several files", "b.jpg", "c.jpg"]])("ends as signed out when the renewal it waits for is refused (%s)", async (_, ...more) => {
    const server = backend();
    ["a.jpg", ...more].forEach(addFile);
    later = LIFETIME_MS + 60_000;

    await store.dispatch(drainUploadQueue());

    expect(session.getState()).toMatchObject({ status: "signedOut", endedByServer: true });
    expect(store.getState().uploads).toMatchObject({ phase: "signedOut", files: [], rejections: [] });
    expect(server.uploads()).toBe(0);
    expect(server.refreshes()).toBe(1);
  });

  it("ends as signed out when the server refuses the upload and then the renewal", async () => {
    const server = backend(() => ({ status: 401, data: { detail: "Unauthorized" } }));
    ["a.jpg", "b.jpg"].forEach(addFile);

    await store.dispatch(drainUploadQueue());

    expect(store.getState().uploads.phase).toBe("signedOut");
    expect(server.uploads()).toBe(1);
  });

  it("keeps the files, still oldest first, for after signing in again", async () => {
    backend();
    ["a.jpg", "b.jpg"].forEach(addFile);
    later = LIFETIME_MS + 60_000;
    await store.dispatch(drainUploadQueue());

    later = 0;
    backend();
    await signIn();

    expect(waitingNames()).toEqual(["a.jpg", "b.jpg"]);
    const sentNames: string[] = [];
    const unsubscribe = store.subscribe(() => {
      const sending = store.getState().uploads.files.find((file) => file.status === "uploading");
      if (sending && sentNames.at(-1) !== sending.name) sentNames.push(sending.name);
    });
    await store.dispatch(drainUploadQueue());
    unsubscribe();
    expect(sentNames).toEqual(["a.jpg", "b.jpg"]);
    expect(waitingNames()).toEqual([]);
  });

  it("is not taken for the sign-in ending when an upload is cancelled while still signed in", async () => {
    const server = backend(() => {
      throw new CanceledError();
    });
    addFile("a.jpg");

    await store.dispatch(drainUploadQueue());

    expect(session.currentAccount()).toBe(ACCOUNT_EMAIL);
    expect(store.getState().uploads).toMatchObject({ phase: "unreachable", files: [{ status: "failed" }] });
    expect(waitingNames()).toEqual(["a.jpg"]);
    expect(server.uploads()).toBe(1);
  });

  // The phone forgets the sign-in before the server has heard the sign-out, and the cache is reset only after.
  it("is cancelled, not unreachable, when its owner signs out while it waits", async () => {
    let answerRefresh: (reply: FakeReply) => void = () => {};
    // The sign-out's own, then the one for the tokens the late renewal brings back.
    const logouts: ((reply: FakeReply) => void)[] = [];
    const sent = serve({
      "POST /auth/mobile/refresh": () => new Promise<FakeReply>((resolve) => (answerRefresh = resolve)),
      "POST /auth/mobile/logout": () => new Promise<FakeReply>((resolve) => logouts.push(resolve)),
    });
    addFile("a.jpg");
    later = LIFETIME_MS + 60_000;
    const draining = store.dispatch(drainUploadQueue());
    await waitFor(() => expect(sent.map((request) => request.route)).toContain("POST /auth/mobile/refresh"));

    const signingOut = session.signOut();
    answerRefresh(signedInReply());
    await draining;

    expect(session.getState().status).toBe("signedIn");
    expect(store.getState().uploads).toMatchObject({ phase: "signedOut", files: [] });
    expect(sent.map((request) => request.route)).not.toContain(UPLOAD);

    logouts.forEach((answer) => answer({ status: 204 }));
    await signingOut;
  });
});
