import { DEFAULT_REQUEST_TIMEOUT_MS } from "@platform/core/constants/requestTimeouts";
import api from "@platform/core/lib/api";
import { configurePlatform } from "@platform/core/platform/configurePlatform";
import { configureStore } from "@reduxjs/toolkit";
import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { taxProfileApi } from "../store/taxProfileApi";

const UNFINISHED = { id: "p1", organization_id: "w1", tax_situations: [], dependents_count: 0, onboarding_completed: false };
const FINISHED = { ...UNFINISHED, tax_situations: ["rental_property"], dependents_count: 1, onboarding_completed: true };
const ANSWERS = { tax_situations: ["rental_property"], filing_status: "single", dependents_count: 1 };

const sent: InternalAxiosRequestConfig[] = [];
let completeStatus = 200;
/** Reads answer with this, so a test can tell the finished profile came from the write and not a refetch. */
let readAnswer: unknown = UNFINISHED;
let openWorkspace = "w1";
let completeAnswer: unknown = FINISHED;

function makeStore() {
  return configureStore({
    reducer: { [taxProfileApi.reducerPath]: taxProfileApi.reducer },
    middleware: (getDefault) => getDefault().concat(taxProfileApi.middleware),
  });
}

function tick(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

beforeAll(() => {
  configurePlatform({
    baseURL: "/api",
    tokenStore: { get: () => "token", set: () => {}, clear: () => {} },
    orgStore: { get: () => openWorkspace },
    isOnLogin: () => false,
  });
  const adapter: AxiosAdapter = (config) => {
    sent.push(config);
    if (config.url === "/tax-profile/complete-onboarding") {
      if (completeStatus >= 400) {
        const response = { data: { detail: "nope" }, status: completeStatus, statusText: "", headers: {}, config };
        return Promise.reject(Object.assign(new Error(String(completeStatus)), { config, response, isAxiosError: true }));
      }
      return Promise.resolve({ data: completeAnswer, status: 200, statusText: "", headers: {}, config });
    }
    return Promise.resolve({ data: readAnswer, status: 200, statusText: "", headers: {}, config });
  };
  api.defaults.adapter = adapter;
});

beforeEach(() => {
  sent.length = 0;
  completeStatus = 200;
  readAnswer = UNFINISHED;
  openWorkspace = "w1";
  completeAnswer = FINISHED;
});

describe("taxProfileApi", () => {
  it("reads the open workspace's profile", async () => {
    const store = makeStore();
    const result = await store.dispatch(taxProfileApi.endpoints.getTaxProfile.initiate());
    expect(result.data).toEqual(UNFINISHED);
    expect(sent.map((config) => `${config.method} ${config.url}`)).toEqual(["get /tax-profile"]);
  });

  it("gives up on the read in time, so a gate waiting on it can't wait forever where there's no default timeout", async () => {
    const store = makeStore();
    await store.dispatch(taxProfileApi.endpoints.getTaxProfile.initiate());
    expect(sent[0]?.timeout).toBe(DEFAULT_REQUEST_TIMEOUT_MS);
  });

  it("posts the answers and holds the finished profile from the answer at once", async () => {
    const store = makeStore();
    store.dispatch(taxProfileApi.endpoints.getTaxProfile.initiate());
    await tick();
    readAnswer = new Promise(() => undefined);
    await store.dispatch(taxProfileApi.endpoints.completeOnboarding.initiate(ANSWERS));
    await tick();

    const posted = sent.find((config) => config.url === "/tax-profile/complete-onboarding");
    expect(posted?.method).toBe("post");
    expect(JSON.parse(posted?.data as string)).toEqual(ANSWERS);
    expect(taxProfileApi.endpoints.getTaxProfile.select()(store.getState()).data).toEqual(FINISHED);
  });

  it("doesn't write another workspace's finished profile into the cache", async () => {
    completeAnswer = { ...FINISHED, organization_id: "w2" };
    const store = makeStore();
    store.dispatch(taxProfileApi.endpoints.getTaxProfile.initiate());
    await tick();
    readAnswer = new Promise(() => undefined);
    await store.dispatch(taxProfileApi.endpoints.completeOnboarding.initiate(ANSWERS));
    await tick();

    expect(taxProfileApi.endpoints.getTaxProfile.select()(store.getState()).data).toEqual(UNFINISHED);
  });

  it("doesn't write the finished profile when the workspace was switched while it saved", async () => {
    const store = makeStore();
    store.dispatch(taxProfileApi.endpoints.getTaxProfile.initiate());
    await tick();
    readAnswer = new Promise(() => undefined);
    const saving = store.dispatch(taxProfileApi.endpoints.completeOnboarding.initiate(ANSWERS));
    openWorkspace = "w2";
    await saving;
    await tick();

    expect(taxProfileApi.endpoints.getTaxProfile.select()(store.getState()).data).toEqual(UNFINISHED);
  });

  it("keeps the unfinished profile when finishing fails", async () => {
    completeStatus = 403;
    const store = makeStore();
    store.dispatch(taxProfileApi.endpoints.getTaxProfile.initiate());
    await tick();
    const result = await store.dispatch(taxProfileApi.endpoints.completeOnboarding.initiate(ANSWERS));
    await tick();

    expect("error" in result).toBe(true);
    expect(taxProfileApi.endpoints.getTaxProfile.select()(store.getState()).data).toEqual(UNFINISHED);
  });
});
