// @vitest-environment jsdom
/**
 * useSaveBrowserTimeZone, driven through the real profile and people slices with a fake axios
 * adapter: it fills in an empty profile time zone, leaves a set one alone, and reloads the
 * follow-ups whose "due today" depends on it.
 */
import api from "@platform/core/lib/api";
import { configurePlatform } from "@platform/core/platform/configurePlatform";
import { baseApi } from "@platform/core/store/baseApi";
import { configureStore } from "@reduxjs/toolkit";
import { renderHook, waitFor } from "@testing-library/react";
import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";
import { createElement, type ReactNode } from "react";
import { Provider } from "react-redux";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { useSaveBrowserTimeZone } from "../hooks/useSaveBrowserTimeZone";
import { peopleApi } from "../store/peopleApi";

const sent: InternalAxiosRequestConfig[] = [];
let savedZone: string | null = null;
let refuseSave = false;

const requests = (method: string, url: string) =>
  sent.filter((config) => config.method === method && config.url === url);

beforeAll(() => {
  configurePlatform({
    baseURL: "/api",
    tokenStore: { get: () => "token", set: () => {}, clear: () => {} },
    orgStore: { get: () => null },
    isOnLogin: () => false,
  });
  const adapter: AxiosAdapter = (config) => {
    sent.push(config);
    const reply = (data: unknown) => Promise.resolve({ data, status: 200, statusText: "", headers: {}, config });
    if (config.url === "/people") return reply({ items: [], total: 0 });
    if (config.method === "patch") {
      if (refuseSave) return Promise.reject(Object.assign(new Error("unknown timezone"), { config, response: { status: 422, data: {} } }));
      savedZone = (JSON.parse(config.data as string) as { timezone: string }).timezone;
    }
    return reply({ id: "profile-1", timezone: savedZone });
  };
  api.defaults.adapter = adapter;
});

beforeEach(() => {
  sent.length = 0;
  savedZone = null;
  refuseSave = false;
});

afterEach(() => vi.restoreAllMocks());

function deviceReports(timeZone: string | undefined) {
  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({ timeZone } as Intl.ResolvedDateTimeFormatOptions);
}

function render(enabled = true) {
  const store = configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefault) => getDefault().concat(baseApi.middleware),
  });
  const wrapper = ({ children }: { children: ReactNode }) => createElement(Provider, { store, children });
  renderHook(() => useSaveBrowserTimeZone({ enabled }), { wrapper });
  const settle = async () => {
    await Promise.all(store.dispatch(baseApi.util.getRunningQueriesThunk()));
    await Promise.all(store.dispatch(baseApi.util.getRunningMutationsThunk()));
  };
  return { store, settle };
}

describe("useSaveBrowserTimeZone", () => {
  it("saves this device's zone to a profile that has none, then reloads the follow-ups", async () => {
    deviceReports("America/Denver");
    const { store, settle } = render();
    store.dispatch(peopleApi.endpoints.listDuePeople.initiate());

    await waitFor(() => expect(requests("patch", "/profile")).toHaveLength(1));
    expect(JSON.parse(requests("patch", "/profile")[0].data as string)).toEqual({ timezone: "America/Denver" });
    await waitFor(() => expect(requests("get", "/people")).toHaveLength(2));
    await settle();
    expect(requests("patch", "/profile")).toHaveLength(1);
  });

  it("never overwrites a zone the profile already has", async () => {
    savedZone = "Europe/London";
    deviceReports("America/Denver");
    const { settle } = render();

    await waitFor(() => expect(requests("get", "/profile")).toHaveLength(1));
    await settle();
    expect(requests("patch", "/profile")).toHaveLength(0);
  });

  it("saves nothing when the device names no zone", async () => {
    deviceReports(undefined);
    const { settle } = render();

    await waitFor(() => expect(requests("get", "/profile")).toHaveLength(1));
    await settle();
    expect(requests("patch", "/profile")).toHaveLength(0);
  });

  it("asks once, not in a loop, when the server refuses the zone", async () => {
    refuseSave = true;
    deviceReports("America/Denver");
    const { settle } = render();

    await waitFor(() => expect(requests("patch", "/profile")).toHaveLength(1));
    await waitFor(() => expect(requests("get", "/profile")).toHaveLength(2));
    await settle();
    expect(requests("patch", "/profile")).toHaveLength(1);
  });

  it("reads nothing while signed out", async () => {
    const { settle } = render(false);
    await settle();
    expect(sent).toHaveLength(0);
  });
});
