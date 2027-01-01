import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { AxiosError, AxiosHeaders, type AxiosRequestConfig, type InternalAxiosRequestConfig } from "axios";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { DEFAULT_REQUEST_TIMEOUT_MS } from "../constants/requestTimeouts";
import { SIGN_IN_CHANGED_MESSAGE } from "../constants/sessionRefresh";

import api from "../lib/api";
import { _resetPlatformForTests, configurePlatform } from "../platform/configurePlatform";
import { _resetSessionRefreshForTests } from "../lib/session-refresh";
import { axiosBaseQuery } from "../store/baseQuery";
import { isCancelledRequest } from "../utils/isCancelledRequest";
import { isNoResponse } from "../utils/isNoResponse";

function configure(adapter: AxiosRequestConfig["adapter"], requestTimeoutMs?: number): void {
  configurePlatform({
    baseURL: "https://api.test",
    requestTimeoutMs,
    tokenStore: { get: () => null, set: () => {}, clear: () => {} },
    orgStore: { get: () => null },
    isOnLogin: () => false,
    onUnload: () => () => {},
  });
  api.defaults.adapter = adapter;
}

const defaultAdapter = api.defaults.adapter;

beforeEach(() => {
  _resetPlatformForTests();
  _resetSessionRefreshForTests();
});

afterEach(() => {
  api.defaults.adapter = defaultAdapter;
});

describe("axiosBaseQuery", () => {
  it("keeps a refusal's Retry-After, so a caller can wait as long as the server asks", async () => {
    configure(async (config) => {
      const response = { data: { detail: "Too many" }, status: 429, statusText: "", headers: new AxiosHeaders({ "Retry-After": "30" }), config };
      throw new AxiosError("Request failed with status code 429", AxiosError.ERR_BAD_REQUEST, config, null, response);
    });

    const result = await axiosBaseQuery({ url: "/things", method: "POST" }, { signal: new AbortController().signal } as never, {});

    expect(result.error).toEqual({ status: 429, data: { detail: "Too many" }, retryAfter: "30" });
  });

  it("leaves Retry-After out of a refusal that didn't send one", async () => {
    configure(async (config) => {
      const response = { data: { detail: "Bad" }, status: 422, statusText: "", headers: new AxiosHeaders(), config };
      throw new AxiosError("Request failed with status code 422", AxiosError.ERR_BAD_REQUEST, config, null, response);
    });

    const result = await axiosBaseQuery({ url: "/things", method: "POST" }, { signal: new AbortController().signal } as never, {});

    expect(result.error).toEqual({ status: 422, data: { detail: "Bad" } });
  });

  it("passes RTK Query's abort signal to the request", async () => {
    const seen: InternalAxiosRequestConfig[] = [];
    configure(async (config) => {
      seen.push(config);
      return { data: { ok: true }, status: 200, statusText: "OK", headers: {}, config };
    });
    const controller = new AbortController();

    const result = await axiosBaseQuery({ url: "/things" }, { signal: controller.signal } as never, {});

    expect(result.data).toEqual({ ok: true });
    expect(seen[0].signal).toBe(controller.signal);
  });

  it("does not send a request whose signal is already aborted", async () => {
    const seen: InternalAxiosRequestConfig[] = [];
    configure(async (config) => {
      seen.push(config);
      return { data: {}, status: 200, statusText: "OK", headers: {}, config };
    });
    const controller = new AbortController();
    controller.abort();

    const result = await axiosBaseQuery({ url: "/things" }, { signal: controller.signal } as never, {});

    expect(seen).toHaveLength(0);
    expect(isCancelledRequest(result.error)).toBe(true);
  });

  it("says a request cancelled because the sign-in changed was cancelled", async () => {
    let account: string | null = "me";
    configurePlatform({
      baseURL: "https://api.test",
      tokenStore: { get: () => null, set: () => {}, clear: () => {}, renewalNeed: async () => "required" },
      orgStore: { get: () => null },
      isOnLogin: () => false,
      onUnload: () => () => {},
      currentAccount: () => account,
      refreshSession: async () => {
        account = null;
        return "signed_out";
      },
    });

    const result = await axiosBaseQuery({ url: "/things" }, { signal: new AbortController().signal } as never, {});

    expect(result.error).toStrictEqual({ name: "CanceledError", status: undefined, data: SIGN_IN_CHANGED_MESSAGE });
    expect(isCancelledRequest(result.error)).toBe(true);
    // Still got no answer, so a screen that only asks that reads it as it always has.
    expect(isNoResponse(result.error)).toBe(true);
  });

  it("hands the upload progress callback to the request", async () => {
    const seen: InternalAxiosRequestConfig[] = [];
    configure(async (config) => {
      seen.push(config);
      return { data: {}, status: 200, statusText: "OK", headers: {}, config };
    });
    const onUploadProgress = (): void => {};

    await axiosBaseQuery({ url: "/upload", method: "POST", onUploadProgress }, { signal: new AbortController().signal } as never, {});

    expect(seen[0].onUploadProgress).toBe(onUploadProgress);
  });

  it("gives a request that names no timeout the platform's default", async () => {
    const seen: InternalAxiosRequestConfig[] = [];
    configure(async (config) => {
      seen.push(config);
      return { data: {}, status: 200, statusText: "OK", headers: {}, config };
    }, DEFAULT_REQUEST_TIMEOUT_MS);

    await axiosBaseQuery({ url: "/things" }, { signal: new AbortController().signal } as never, {});

    expect(seen[0].timeout).toBe(DEFAULT_REQUEST_TIMEOUT_MS);
  });

  it("sets no timeout when the platform names no default", async () => {
    const seen: InternalAxiosRequestConfig[] = [];
    const adapter = async (config: InternalAxiosRequestConfig) => {
      seen.push(config);
      return { data: {}, status: 200, statusText: "OK", headers: {}, config };
    };
    configure(adapter, DEFAULT_REQUEST_TIMEOUT_MS);
    // Configured again without one, as a web app is: the earlier default must not linger.
    configure(adapter);

    await axiosBaseQuery({ url: "/things" }, { signal: new AbortController().signal } as never, {});

    expect(seen[0].timeout).toBe(0);
  });

  it("lets a request's own timeout replace the platform's default", async () => {
    const seen: InternalAxiosRequestConfig[] = [];
    configure(async (config) => {
      seen.push(config);
      return { data: {}, status: 200, statusText: "OK", headers: {}, config };
    }, DEFAULT_REQUEST_TIMEOUT_MS);

    await axiosBaseQuery({ url: "/upload", method: "POST", timeout: 300_000 }, { signal: new AbortController().signal } as never, {});

    expect(seen[0].timeout).toBe(300_000);
  });

  it("reports a request the server never answers as getting no answer at all", async () => {
    // A real socket that accepts the request and never replies: the timeout is the adapter's to enforce.
    const server = createServer(() => {});
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    configure("http");
    api.defaults.baseURL = `http://127.0.0.1:${port}`;

    try {
      const result = await axiosBaseQuery({ url: "/things", timeout: 50 }, { signal: new AbortController().signal } as never, {});

      expect(result.error).toEqual({ status: undefined, data: "timeout of 50ms exceeded" });
      expect(isCancelledRequest(result.error)).toBe(false);
    } finally {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
