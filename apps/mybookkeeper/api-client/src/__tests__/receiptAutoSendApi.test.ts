import api from "@platform/core/lib/api";
import { configurePlatform } from "@platform/core/platform/configurePlatform";
import { baseApi } from "@platform/core/store/baseApi";
import { configureStore } from "@reduxjs/toolkit";
import type { AxiosAdapter } from "axios";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { rentReceiptsApi } from "../store/rentReceiptsApi";

interface Call {
  method: string;
  url: string;
  data: unknown;
}

const calls: Call[] = [];
let saved = false;
let failWrites = false;

function newStore() {
  return configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefault) => getDefault().concat(baseApi.middleware),
  });
}

const settingSelector = rentReceiptsApi.endpoints.getReceiptAutoSend.select();

function cachedSetting(store: ReturnType<typeof newStore>) {
  return settingSelector(store.getState() as Parameters<typeof settingSelector>[0]).data;
}

beforeAll(() => {
  configurePlatform({
    baseURL: "/api",
    tokenStore: { get: () => "token", set: () => {}, clear: () => {} },
    orgStore: { get: () => "w1" },
    isOnLogin: () => false,
  });
  const adapter: AxiosAdapter = (config) => {
    const method = (config.method ?? "get").toLowerCase();
    calls.push({ method, url: config.url ?? "", data: config.data ? JSON.parse(String(config.data)) : undefined });
    if (method === "put") {
      if (failWrites) {
        return Promise.reject(Object.assign(new Error("forbidden"), { isAxiosError: true, response: { status: 403, data: {}, config } }));
      }
      saved = JSON.parse(String(config.data)).enabled;
    }
    return Promise.resolve({ data: { enabled: saved }, status: 200, statusText: "", headers: {}, config });
  };
  api.defaults.adapter = adapter;
});

beforeEach(() => {
  calls.length = 0;
  saved = false;
  failWrites = false;
});

describe("receipt auto-send setting", () => {
  it("reads the setting from the server", async () => {
    saved = true;
    const store = newStore();

    const result = await store.dispatch(rentReceiptsApi.endpoints.getReceiptAutoSend.initiate());

    expect(result.data).toEqual({ enabled: true });
    expect(calls).toEqual([{ method: "get", url: "/rent-receipts/auto-send", data: undefined }]);
  });

  it("saving it puts the new value and the cached setting moves to what the server saved", async () => {
    const store = newStore();
    await store.dispatch(rentReceiptsApi.endpoints.getReceiptAutoSend.initiate());

    await store.dispatch(rentReceiptsApi.endpoints.setReceiptAutoSend.initiate({ enabled: true }));

    expect(calls[calls.length - 1]).toEqual({ method: "put", url: "/rent-receipts/auto-send", data: { enabled: true } });
    expect(cachedSetting(store)).toEqual({ enabled: true });
  });

  it("a refused save leaves the cached setting as it was", async () => {
    const store = newStore();
    await store.dispatch(rentReceiptsApi.endpoints.getReceiptAutoSend.initiate());
    failWrites = true;

    const result = await store.dispatch(rentReceiptsApi.endpoints.setReceiptAutoSend.initiate({ enabled: true }));

    expect(result).toHaveProperty("error");
    expect(cachedSetting(store)).toEqual({ enabled: false });
  });
});
