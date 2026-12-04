import { fakeFiles, File, resetFakeFiles } from "@platform/mobile/test-support/fakeFileSystem";
import { AI_PERMISSION_FILE } from "../src/constants/aiPermission";
import { DEMO_WELCOME_FILE } from "../src/constants/demoWelcome";
import { allowAi, hasAiPermission } from "../src/features/aiPermission/aiPermission";
import { addToQueue, pendingUploads } from "../src/features/capture/uploadQueueFiles";
import { dismissDemoWelcome } from "../src/features/demoWelcome/demoWelcome";
import { loadReplyDraft, saveReplyDraft } from "../src/features/inquiries/replyDrafts";
import { isOnboardingRemembered, rememberOnboarding } from "../src/features/onboarding/onboardedWorkspaces";
import { heldFileSize, holdFile } from "../src/features/uploads/heldFile";
import { readSavedWorkspace, saveWorkspace } from "../src/features/workspace/savedWorkspace";
import { session } from "../src/lib/session";

jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

const SOURCE = "cache:/picked.pdf";
const WORKSPACE = { id: "w1", name: "Lake House", org_role: "owner" } as const;
const DRAFT = { subject: "About the room", body: "Yes, it's open.", templateId: null };

function diskIsFull(method: "writeSync" | "moveSync"): void {
  jest.spyOn(File.prototype, method).mockImplementation(() => {
    throw new Error("disk full");
  });
}

beforeEach(() => {
  resetFakeFiles();
  jest.spyOn(session, "getState").mockReturnValue({ status: "signedIn", email: "me@example.com" } as never);
});

afterEach(() => {
  jest.restoreAllMocks();
});

// Everything here is read back in the same tick, as the app does: a save still in flight reads as nothing.
describe("what's saved on the phone is there as soon as the save returns", () => {
  it("a reply draft", () => {
    saveReplyDraft("i1", DRAFT);
    expect(loadReplyDraft("i1")).toEqual(DRAFT);
  });

  it("the chosen workspace", () => {
    saveWorkspace(WORKSPACE);
    expect(readSavedWorkspace()).toEqual({ id: "w1", name: "Lake House", role: "owner" });
  });

  it("the AI permission", () => {
    allowAi();
    expect(hasAiPermission()).toBe(true);
  });

  it("the dismissed demo welcome", () => {
    dismissDemoWelcome();
    expect(new File("doc:", DEMO_WELCOME_FILE).textSync()).toBe("1");
  });

  it("a workspace that's set up", () => {
    rememberOnboarding("w1");
    expect(isOnboardingRemembered("w1")).toBe(true);
  });

  it("a file held for upload", () => {
    resetFakeFiles([SOURCE]);
    const held = holdFile(SOURCE, "lease.pdf");
    expect(fakeFiles()).toEqual([held]);
    expect(heldFileSize(held)).toBe(0);
  });

  it("a photo waiting to be sent", () => {
    resetFakeFiles([SOURCE]);
    addToQueue("w1", SOURCE, "receipt.jpg");
    expect(pendingUploads("w1").map((upload) => upload.name)).toEqual(["receipt.jpg"]);
  });
});

describe("a save the phone refuses", () => {
  it.each([
    ["the chosen workspace", () => saveWorkspace(WORKSPACE), "Couldn't save the chosen workspace"],
    ["the dismissed demo welcome", () => dismissDemoWelcome(), "Couldn't save that the demo notice was seen"],
    ["a workspace that's set up", () => rememberOnboarding("w1"), "Couldn't remember that the workspace is set up"],
  ])("of %s is logged and doesn't throw", (_what, save, message) => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    diskIsFull("writeSync");
    expect(save).not.toThrow();
    expect(warn).toHaveBeenCalledWith(message, expect.any(Error));
  });

  it("of a reply draft doesn't get in the way of writing", () => {
    diskIsFull("writeSync");
    expect(() => saveReplyDraft("i1", DRAFT)).not.toThrow();
    expect(loadReplyDraft("i1")).toBeNull();
  });

  it("of the AI permission throws, and the answer stays no", () => {
    diskIsFull("writeSync");
    expect(allowAi).toThrow("disk full");
    expect(new File("doc:", AI_PERMISSION_FILE).exists).toBe(true);
    expect(hasAiPermission()).toBe(false);
  });

  it("of a file to hold throws, and removes the picked copy", () => {
    resetFakeFiles([SOURCE]);
    diskIsFull("moveSync");
    expect(() => holdFile(SOURCE, "lease.pdf")).toThrow("disk full");
    expect(fakeFiles()).toEqual([]);
  });

  it("of a photo to queue throws, so the camera can say so", () => {
    resetFakeFiles([SOURCE]);
    diskIsFull("moveSync");
    expect(() => addToQueue("w1", SOURCE, "receipt.jpg")).toThrow("disk full");
    expect(pendingUploads("w1")).toEqual([]);
  });
});
