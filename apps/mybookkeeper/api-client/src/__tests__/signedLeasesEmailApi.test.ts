import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { configurePlatform } from "@platform/core/platform/configurePlatform";
import { configureStore } from "@reduxjs/toolkit";
import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import "../store/signedLeasesApi";

const sent: InternalAxiosRequestConfig[] = [];

function makeStore() {
  return configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefault) => getDefault().concat(baseApi.middleware),
  });
}

type Initiate = { initiate: (arg?: unknown) => Parameters<ReturnType<typeof makeStore>["dispatch"]>[0] };
const endpoints = baseApi.endpoints as unknown as Record<string, Initiate>;

beforeAll(() => {
  configurePlatform({
    baseURL: "/api",
    tokenStore: { get: () => "token", set: () => {}, clear: () => {} },
    orgStore: { get: () => "w1" },
    isOnLogin: () => false,
  });
  const adapter: AxiosAdapter = (config) => {
    sent.push(config);
    return Promise.resolve({ data: [], status: 200, statusText: "", headers: {}, config });
  };
  api.defaults.adapter = adapter;
});

beforeEach(() => {
  sent.length = 0;
});

describe("signedLeasesApi emailSignedLeaseToTenant", () => {
  it("posts no body for a bare lease id, so every emailable file is sent", async () => {
    await makeStore().dispatch(endpoints.emailSignedLeaseToTenant.initiate("l1"));
    expect(sent[0].method).toBe("post");
    expect(sent[0].url).toBe("/signed-leases/l1/email-tenant");
    expect(sent[0].data).toBeUndefined();
  });

  it("posts the chosen attachment ids", async () => {
    await makeStore().dispatch(endpoints.emailSignedLeaseToTenant.initiate({ leaseId: "l1", attachmentIds: ["a", "b"] }));
    expect(sent[0].url).toBe("/signed-leases/l1/email-tenant");
    expect(JSON.parse(sent[0].data as string)).toEqual({ attachment_ids: ["a", "b"] });
  });

  it("posts no body when the object form names no ids", async () => {
    await makeStore().dispatch(endpoints.emailSignedLeaseToTenant.initiate({ leaseId: "l1" }));
    expect(sent[0].data).toBeUndefined();
  });
});
