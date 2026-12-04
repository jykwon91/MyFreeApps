import { CLIENT_ERROR_MESSAGE_MAX_LENGTH } from "@platform/core/constants/clientErrors";
import type { ClientErrorReport } from "@platform/core/types/clientError/client-error-report";
import { File, Paths } from "expo-file-system";
import {
  ERROR_REPORTS_PER_LAUNCH_MAX,
  PENDING_ERROR_REPORT_MAX_AGE_MS,
  PENDING_ERROR_REPORTS_FILE,
  PENDING_ERROR_REPORTS_SESSION_WAIT_MS,
} from "../constants/errorReporting";
import * as buildModule from "../errorReporting/buildClientErrorReport";
import { installErrorReporting, reportClientError, resetErrorReporting, setReportedScreen } from "../errorReporting/errorReporter";
import type { ErrorReporterGlobals } from "../types/ErrorReporterGlobals";
import type { ErrorReportingConfig } from "../types/ErrorReportingConfig";
import type { SessionState } from "../types/SessionState";
import type { GlobalErrorHandler } from "../types/GlobalErrorHandler";
import type { PromiseRejectionTrackerOptions } from "../types/PromiseRejectionTrackerOptions";
import { resetFakeFiles } from "../../test-support/fakeFileSystem";

// This file tests what is sent, so it sends, to a fake fetch.
jest.unmock("../errorReporting/sendClientErrorReport");

jest.mock("expo-file-system", () => jest.requireActual("../../test-support/fakeFileSystem"));
jest.mock("expo-application", () => ({ nativeApplicationVersion: "1.4.2", nativeBuildVersion: "57" }));
jest.mock("expo-device", () => ({ modelName: "Pixel 9" }));

const API = "https://api.example.org/api";
const pendingFile = new File(Paths.cache, PENDING_ERROR_REPORTS_FILE);

const globals = globalThis as ErrorReporterGlobals;

let installedHandler: GlobalErrorHandler;
let previousHandler: jest.Mock;
let tracker: PromiseRejectionTrackerOptions | null;
let fetchMock: jest.Mock;
let token: string | null;
let sessionState: SessionState;
let sessionListeners: Set<() => void>;

const session: ErrorReportingConfig["session"] = {
  tokenStore: { get: () => token, set: () => undefined, clear: () => undefined },
  getState: () => sessionState,
  subscribe: (listener) => {
    sessionListeners.add(listener);
    return () => sessionListeners.delete(listener);
  },
};

function sessionBecomes(next: SessionState): void {
  sessionState = next;
  sessionListeners.forEach((listener) => listener());
}

function answer(status: number): void {
  fetchMock.mockImplementation(async () => new Response(null, { status }));
}

function sent(): ClientErrorReport[] {
  return fetchMock.mock.calls.map(([, init]) => JSON.parse((init as RequestInit).body as string) as ClientErrorReport);
}

function kept(): ClientErrorReport[] {
  return pendingFile.exists ? (JSON.parse(pendingFile.textSync()) as ClientErrorReport[]) : [];
}

function install(): void {
  installErrorReporting({ baseUrl: API, session });
}

/** The app was closed and opened again: the module starts over, the disk doesn't. */
function relaunch(): void {
  resetErrorReporting();
  install();
}

async function settle(): Promise<void> {
  for (let i = 0; i < 5; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
}

beforeEach(() => {
  resetFakeFiles();
  token = null;
  sessionState = { status: "signedOut", endedByServer: false, lastEmail: null };
  sessionListeners = new Set();
  tracker = null;
  previousHandler = jest.fn();
  let current: GlobalErrorHandler = previousHandler;
  globals.ErrorUtils = {
    getGlobalHandler: () => current,
    setGlobalHandler: (handler) => {
      current = handler;
      installedHandler = handler;
    },
  };
  globals.HermesInternal = { enablePromiseRejectionTracker: (options) => { tracker = options; } };
  fetchMock = jest.fn();
  answer(204);
  globalThis.fetch = fetchMock;
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  resetErrorReporting();
  delete globals.ErrorUtils;
  delete globals.HermesInternal;
  jest.restoreAllMocks();
});

describe("uncaught errors", () => {
  it("are sent, then still reach the handler that was there before", async () => {
    install();
    const error = new TypeError("x is undefined");
    installedHandler(error, false);
    await settle();

    expect(previousHandler).toHaveBeenCalledWith(error, false);
    const [report] = sent();
    expect(report).toMatchObject({
      platform: "ios",
      kind: "uncaught",
      message: "TypeError: x is undefined",
      app_version: "1.4.2",
      tags: { build: "57", device: "Pixel 9" },
    });
    expect(report.stack).toContain("x is undefined");
    expect(fetchMock.mock.calls[0][0]).toBe(`${API}/errors`);
  });

  it("say which screen was showing", async () => {
    install();
    setReportedScreen("/recipes/[id]");
    installedHandler(new Error("boom"), false);
    await settle();
    expect(sent()[0].screen).toBe("/recipes/[id]");
  });

  it("leave out a screen the server would refuse", async () => {
    install();
    setReportedScreen("/recipes/42?token=abc");
    installedHandler(new Error("boom"), false);
    await settle();
    expect(sent()[0].screen).toBeUndefined();
  });

  it("go with the access token when signed in, and without one when not", async () => {
    install();
    installedHandler(new Error("signed out"), false);
    token = "access-token";
    installedHandler(new Error("signed in"), false);
    await settle();

    const headers = fetchMock.mock.calls.map(([, init]) => (init as RequestInit).headers as Record<string, string>);
    expect(headers[0].Authorization).toBeUndefined();
    expect(headers[1].Authorization).toBe("Bearer access-token");
  });

  it("are sent as JSON, since the server refuses any other body", async () => {
    install();
    installedHandler(new Error("boom"), false);
    await settle();

    const [, init] = fetchMock.mock.calls[0];
    expect(((init as RequestInit).headers as Record<string, string>)["Content-Type"]).toBe("application/json");
  });

  it("are cut to what the server accepts", async () => {
    install();
    installedHandler(new Error("x".repeat(CLIENT_ERROR_MESSAGE_MAX_LENGTH * 2)), false);
    await settle();
    expect(sent()[0].message).toHaveLength(CLIENT_ERROR_MESSAGE_MAX_LENGTH);
  });

  it("aren't sent again when the same one repeats straight away", async () => {
    install();
    for (let i = 0; i < 3; i += 1) installedHandler(new Error("render loop"), false);
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("stop being sent after the launch's limit", async () => {
    install();
    for (let i = 0; i < ERROR_REPORTS_PER_LAUNCH_MAX + 5; i += 1) installedHandler(new Error(`error ${i}`), false);
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(ERROR_REPORTS_PER_LAUNCH_MAX);
  });

  it("aren't even made into reports once the launch's limit is reached", async () => {
    install();
    for (let i = 0; i < ERROR_REPORTS_PER_LAUNCH_MAX; i += 1) installedHandler(new Error(`error ${i}`), false);
    const build = jest.spyOn(buildModule, "buildClientErrorReport");
    installedHandler(new Error("one more"), false);
    expect(build).not.toHaveBeenCalled();
  });
});

describe("a second install, as after a Fast Refresh", () => {
  it("doesn't wrap the global handler again", async () => {
    install();
    const first = installedHandler;
    install();
    expect(installedHandler).toBe(first);
    installedHandler(new Error("once"), false);
    await settle();
    expect(previousHandler).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("keeps the reporter's state on globalThis", () => {
    install();
    expect(globals.__platformErrorReporter?.installed).toBe(true);
  });
});

describe("a fatal error", () => {
  it("is written to disk before the app ends, not sent", () => {
    install();
    const error = new Error("fatal boom");
    installedHandler(error, true);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(kept()).toEqual([expect.objectContaining({ kind: "fatal", message: "Error: fatal boom" })]);
    expect(previousHandler).toHaveBeenCalledWith(error, true);
  });

  it("is sent on the next launch, and then forgotten", async () => {
    install();
    installedHandler(new Error("fatal boom"), true);

    relaunch();
    await settle();

    expect(sent()).toEqual([expect.objectContaining({ kind: "fatal", message: "Error: fatal boom" })]);
    expect(pendingFile.exists).toBe(false);
  });

  it("waits for the stored session, so it goes signed in", async () => {
    install();
    await settle();
    installedHandler(new Error("fatal boom"), true);
    resetErrorReporting();
    sessionState = { status: "restoring" };
    install();
    await settle();
    expect(fetchMock).not.toHaveBeenCalled();

    token = "access-token";
    sessionBecomes({ status: "signedIn", email: "a@b.co", sessionId: "s" });
    await settle();
    const [, init] = fetchMock.mock.calls[0];
    expect(((init as RequestInit).headers as Record<string, string>).Authorization).toBe("Bearer access-token");
    expect(pendingFile.exists).toBe(false);
  });

  it("goes signed out when the session takes too long to read", async () => {
    install();
    await settle();
    installedHandler(new Error("fatal boom"), true);
    resetErrorReporting();
    sessionState = { status: "restoring" };
    jest.useFakeTimers();
    try {
      install();
      jest.advanceTimersByTime(PENDING_ERROR_REPORTS_SESSION_WAIT_MS);
    } finally {
      jest.useRealTimers();
    }
    await settle();
    expect(sent()).toEqual([expect.objectContaining({ kind: "fatal" })]);
    expect(sessionListeners.size).toBe(0);
  });

  it("is kept for the launch after when there's no network", async () => {
    install();
    installedHandler(new Error("fatal boom"), true);
    fetchMock.mockRejectedValue(new TypeError("Network request failed"));

    relaunch();
    await settle();

    expect(kept()).toEqual([expect.objectContaining({ message: "Error: fatal boom" })]);
  });

  it("is dropped when the server refuses it, since it would refuse it again", async () => {
    install();
    installedHandler(new Error("fatal boom"), true);
    answer(422);

    relaunch();
    await settle();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(kept()).toEqual([]);
  });

  it("is dropped rather than sent once it's too old", async () => {
    const old: ClientErrorReport = {
      platform: "ios",
      kind: "fatal",
      message: "old",
      tags: {},
      occurred_at: new Date(Date.now() - PENDING_ERROR_REPORT_MAX_AGE_MS - 1000).toISOString(),
    };
    pendingFile.writeSync(JSON.stringify([old]));

    install();
    await settle();

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("left in a damaged file is skipped without failing", async () => {
    pendingFile.writeSync("{not json");
    expect(() => install()).not.toThrow();
    await settle();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("an app without sign-in", () => {
  it("sends reports signed out, and kept ones without waiting for a session", async () => {
    installErrorReporting({ baseUrl: API });
    installedHandler(new Error("fatal boom"), true);
    resetErrorReporting();
    installErrorReporting({ baseUrl: API });
    installedHandler(new Error("boom"), false);
    await settle();

    expect(sent()).toHaveLength(2);
    expect(sent()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: "fatal", message: "Error: fatal boom" }),
        expect.objectContaining({ kind: "uncaught", message: "Error: boom" }),
      ]),
    );
    const headers = fetchMock.mock.calls.map(([, init]) => (init as RequestInit).headers as Record<string, string>);
    expect(headers.every((h) => h.Authorization === undefined)).toBe(true);
  });
});

describe("a failing send", () => {
  it("is never reported itself, and never reaches the app", async () => {
    install();
    fetchMock.mockRejectedValue(new TypeError("Network request failed"));

    expect(() => installedHandler(new Error("boom"), false)).not.toThrow();
    await settle();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(tracker).not.toBeNull();
    expect(previousHandler).toHaveBeenCalledTimes(1);
  });

  it("doesn't loop when sending causes another error", async () => {
    install();
    fetchMock.mockImplementation(() => {
      installedHandler(new Error("thrown while sending"), false);
      throw new Error("fetch broke");
    });

    installedHandler(new Error("first"), false);
    await settle();

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("unhandled promise rejections", () => {
  it("are sent as rejections", async () => {
    install();
    tracker?.onUnhandled(1, new Error("nobody caught me"));
    await settle();
    expect(sent()).toEqual([expect.objectContaining({ kind: "unhandled_rejection", message: "Error: nobody caught me" })]);
  });

  it("are sent even when what was rejected isn't an Error", async () => {
    install();
    tracker?.onUnhandled(2, { status: 500 });
    await settle();
    expect(sent()[0].message).toBe('{"status":500}');
  });
});

describe("reportClientError", () => {
  it("sends a handled failure with its code and still logs it", async () => {
    install();
    const error = new Error("keychain locked");
    reportClientError({ description: "Couldn't store the new session", error, code: "session_store_failed" });
    await settle();

    expect(console.warn).toHaveBeenCalledWith("Couldn't store the new session", error);
    expect(sent()).toEqual([
      expect.objectContaining({ kind: "handled", error_code: "session_store_failed", message: "Couldn't store the new session: Error: keychain locked" }),
    ]);
  });

  it("holds reports made before the reporter is set up, and sends them once it is", async () => {
    reportClientError({ description: "Too early", code: "early" });
    expect(fetchMock).not.toHaveBeenCalled();

    install();
    await settle();
    expect(sent()).toEqual([expect.objectContaining({ error_code: "early" })]);
  });

  it("leaves out a code the server would refuse, and sends the rest", async () => {
    install();
    reportClientError({ description: "Odd code", code: "has spaces" });
    await settle();
    expect(sent()[0].error_code).toBeUndefined();
  });
});

describe("without React Native's globals, as in a test or an unusual engine", () => {
  it("installs without failing and still reports handled failures", async () => {
    delete globals.ErrorUtils;
    delete globals.HermesInternal;
    expect(() => install()).not.toThrow();
    reportClientError({ description: "Still sent" });
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
