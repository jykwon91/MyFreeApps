import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import api from "../lib/api";
import { _resetSessionRefreshForTests } from "../lib/session-refresh";
import { _resetPlatformForTests, configurePlatform } from "../platform/configurePlatform";
import type { SessionRefreshResult } from "../platform/types/SessionRefreshResult";

const originalAdapter = api.defaults.adapter;
let sent: InternalAxiosRequestConfig[] = [];

/** A phone signed in as `account` whose access token has to be renewed before anything goes out. */
function setUp({ result = "refreshed", account = "me", duringRefresh }: {
  result?: SessionRefreshResult;
  account?: string | null;
  duringRefresh?: (state: { account: string | null; org: string }) => void;
} = {}) {
  const state = { token: null as string | null, account, org: "org1", due: true };
  const refresh = vi.fn(async () => {
    duringRefresh?.(state);
    if (result === "refreshed") {
      state.token = "new";
      state.due = false;
    }
    if (result === "signed_out") state.account = null;
    return result;
  });
  const needsRenewal = vi.fn(async () => state.due);
  configurePlatform({
    baseURL: "https://api.test",
    tokenStore: {
      get: () => state.token,
      set: (value) => {
        state.token = value;
      },
      clear: () => {
        state.token = null;
        state.due = false;
      },
      needsRenewal,
    },
    orgStore: { get: () => state.org },
    isOnLogin: () => false,
    refreshSession: refresh,
    currentAccount: () => state.account,
  });
  return { state, refresh, needsRenewal };
}

beforeEach(() => {
  sent = [];
  const adapter: AxiosAdapter = async (config) => {
    sent.push(config);
    return { data: null, status: 200, statusText: "", headers: {}, config };
  };
  api.defaults.adapter = adapter;
  _resetSessionRefreshForTests();
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  _resetPlatformForTests();
});

describe("a request on a platform whose sign-in has to be renewed first", () => {
  it("goes once, with the renewed token", async () => {
    const { refresh } = setUp();
    await api.get("/recipes");
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(sent.map((config) => config.headers.Authorization)).toEqual(["Bearer new"]);
  });

  it("shares one renewal with the requests waiting beside it", async () => {
    const { refresh } = setUp();
    await Promise.all([api.get("/recipes"), api.get("/recipes/r1")]);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(sent.map((config) => config.headers.Authorization)).toEqual(["Bearer new", "Bearer new"]);
  });

  it("isn't sent as a stranger's when the renewal gets no answer, and reads as no response", async () => {
    const { refresh } = setUp({ result: "unavailable" });
    const error = await api.get("/recipes").catch((caught: unknown) => caught);
    expect(error).toMatchObject({ code: "ERR_NETWORK" });
    expect(error).not.toHaveProperty("response.status");
    // The next one, soon after, doesn't ask the server again.
    await expect(api.get("/recipes")).rejects.toThrow();
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(sent).toEqual([]);
  });

  it("goes without a token once the server has ended the sign-in", async () => {
    setUp({ result: "signed_out", account: null });
    await api.get("/recipes");
    expect(sent.map((config) => config.headers.Authorization)).toEqual([undefined]);
  });

  it("isn't sent for someone who signed in while it waited", async () => {
    setUp({
      duringRefresh: (state) => {
        state.account = "someone else";
      },
    });
    await expect(api.post("/recipes", {})).rejects.toThrow("Someone else signed in");
    expect(sent).toEqual([]);
  });

  it("stays in the workspace it was started in", async () => {
    setUp({
      duringRefresh: (state) => {
        state.org = "org2";
      },
    });
    await api.get("/documents");
    expect(sent[0]?.headers["X-Organization-Id"]).toBe("org1");
  });

  it.each(["/auth/mobile/login", "/auth/mobile/refresh", "/auth/mobile/logout"])("doesn't hold up %s", async (url) => {
    const { needsRenewal } = setUp();
    await api.post(url, {});
    expect(needsRenewal).not.toHaveBeenCalled();
    expect(sent).toHaveLength(1);
  });

  it("doesn't hold up a request that brings its own Authorization", async () => {
    const { needsRenewal } = setUp();
    await api.get("/recipes", { headers: { Authorization: "Bearer its-own" } });
    expect(needsRenewal).not.toHaveBeenCalled();
    expect(sent[0]?.headers.Authorization).toBe("Bearer its-own");
  });
});
