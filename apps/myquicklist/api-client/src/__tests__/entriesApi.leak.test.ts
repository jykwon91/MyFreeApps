import { configureStore } from "@reduxjs/toolkit";
import api from "@platform/core/lib/api";
import { configurePlatform } from "@platform/core/platform/configurePlatform";
import type { AxiosAdapter } from "axios";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { entriesApi } from "../store/entriesApi";
import { isSaving } from "../store/savesInFlight";
import { entryOf } from "./fixtures/quickListFixtures";
import { captureUnhandledRejection } from "./support/captureUnhandledRejection";

const optimistic = vi.hoisted(() => ({ broken: false }));

// Make the optimistic patch itself throw, to prove the in-flight count can't leak.
vi.mock("../utils/entryChanges", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../utils/entryChanges")>();
  return {
    ...actual,
    withChanges: (...args: Parameters<typeof actual.withChanges>) => {
      if (optimistic.broken) throw new Error("optimistic patch failed");
      return actual.withChanges(...args);
    },
  };
});

const note = entryOf({ id: "a", client_id: "ca", category_status: "sorted" });

const adapter: AxiosAdapter = async (config) => {
  const data = config.method === "get" ? { items: [note], has_more: false, next_cursor: null } : note;
  return { data, status: 200, statusText: "OK", headers: {}, config };
};

beforeAll(() => {
  configurePlatform({
    baseURL: "https://api.test",
    tokenStore: { get: () => null, set: () => {}, clear: () => {} },
    orgStore: { get: () => null },
    isOnLogin: () => false,
  });
  api.defaults.adapter = adapter;
});

describe("a save whose optimistic patch throws", () => {
  it("surfaces the error and doesn't leave the note counted as saving", async () => {
    const store = configureStore({
      reducer: { [entriesApi.reducerPath]: entriesApi.reducer },
      middleware: (getDefault) => getDefault().concat(entriesApi.middleware),
    });
    await store.dispatch(entriesApi.endpoints.getRecentEntries.initiate());
    optimistic.broken = true;
    try {
      const reason = await captureUnhandledRejection(async () => {
        await store.dispatch(entriesApi.endpoints.updateEntry.initiate({ id: "a", changes: { done: true } }));
      });
      expect(reason).toEqual(new Error("optimistic patch failed"));
    } finally {
      optimistic.broken = false;
    }
    expect(isSaving("a")).toBe(false);
  });
});
