import { CLIENT_ERRORS_PATH } from "@platform/core/constants/clientErrors";
import api from "@platform/core/lib/api";
import { _resetPlatformForTests, configurePlatform } from "@platform/core/platform/configurePlatform";
import type { ClientErrorReport } from "@platform/core/types/clientError/client-error-report";
import type { AxiosAdapter } from "axios";
import { requestRefresh } from "../auth/mobileAuthApi";
import { installErrorReporting, resetErrorReporting } from "../errorReporting/errorReporter";

// This file tests what is sent, so it sends, to a fake fetch.
jest.unmock("../errorReporting/sendClientErrorReport");

jest.mock("expo-file-system", () => jest.requireActual("../../test-support/fakeFileSystem"));
jest.mock("expo-application", () => ({ nativeApplicationVersion: "1.4.2", nativeBuildVersion: "57" }));
jest.mock("expo-device", () => ({ modelName: "Pixel 9" }));

const API = "https://api.test";
const originalAdapter = api.defaults.adapter;
let asked: string[];
let fetchSpy: jest.SpyInstance;

function answering(status: number, data: unknown): AxiosAdapter {
  return async (config) => {
    asked.push(config.url ?? "");
    const response = { status, data, statusText: "", headers: {}, config };
    if (status < 400) return response;
    throw Object.assign(new Error(String(status)), { isAxiosError: true, config, response });
  };
}

const offline: AxiosAdapter = async (config) => {
  throw Object.assign(new Error("Network Error"), { isAxiosError: true, config });
};

function reports(): ClientErrorReport[] {
  return fetchSpy.mock.calls.map(([, init]) => JSON.parse((init as RequestInit).body as string) as ClientErrorReport);
}

beforeEach(() => {
  asked = [];
  jest.useFakeTimers();
  jest.spyOn(console, "warn").mockImplementation(() => {});
  fetchSpy = jest.spyOn(globalThis, "fetch").mockResolvedValue({ status: 204 } as Response);
  _resetPlatformForTests();
  configurePlatform({
    baseURL: API,
    tokenStore: { get: () => null, set: () => {}, clear: () => {} },
    orgStore: { get: () => null },
    isOnLogin: () => false,
    refreshSession: async () => "unavailable",
  });
  resetErrorReporting();
  installErrorReporting({ baseUrl: API });
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  resetErrorReporting();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("a renewal the server answers without renewing or refusing", () => {
  it.each([
    [429, { detail: "Too many requests" }],
    [500, {}],
    [503, {}],
    [401, { detail: "something else" }],
    [404, { detail: "Not Found" }],
  ])("is reported with its status: %i %j", async (status, body) => {
    api.defaults.adapter = answering(status, body);

    await expect(requestRefresh("secret-refresh-token")).resolves.toBe("no_answer");

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0][0]).toBe(`${API}${CLIENT_ERRORS_PATH}`);
    expect(reports()[0]).toMatchObject({ kind: "handled", error_code: "session_refresh_failed" });
    expect(reports()[0]?.message).toContain(String(status));
    expect(JSON.stringify(reports())).not.toContain("secret-refresh-token");
    // The report doesn't go through the API client, so it can't start another renewal.
    expect(asked).toEqual(["/auth/mobile/refresh"]);
  });

  it("doesn't wait for the report to be sent", async () => {
    fetchSpy.mockReturnValue(new Promise(() => {}));
    api.defaults.adapter = answering(503, {});

    await expect(requestRefresh("r")).resolves.toBe("no_answer");
  });

  it("isn't reported when the server refused the sign-in", async () => {
    api.defaults.adapter = answering(401, { detail: "refresh_invalid" });
    await expect(requestRefresh("r")).resolves.toBe("refused");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("isn't reported when it succeeded, or no answer came at all", async () => {
    api.defaults.adapter = answering(200, { access_token: "a", refresh_token: "r", session_id: "s" });
    await requestRefresh("r");
    api.defaults.adapter = offline;
    await expect(requestRefresh("r")).resolves.toBe("no_answer");
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
