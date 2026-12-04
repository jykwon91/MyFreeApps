import { AxiosError, isCancel } from "axios";
import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import api from "../lib/api";
import { _resetSessionRefreshForTests } from "../lib/session-refresh";
import { _resetPlatformForTests, configurePlatform } from "../platform/configurePlatform";
import type { SessionRefreshResult } from "../platform/types/SessionRefreshResult";
import type { SignInRenewalNeed } from "../platform/types/SignInRenewalNeed";

const originalAdapter = api.defaults.adapter;
let sent: InternalAxiosRequestConfig[] = [];

interface PhoneState {
  token: string | null;
  account: string | null;
  org: string;
  need: SignInRenewalNeed;
}

interface SetUpOptions {
  need?: SignInRenewalNeed;
  token?: string | null;
  account?: string | null;
  result?: SessionRefreshResult;
  duringRefresh?: (state: PhoneState) => void | Promise<void>;
  canRefresh?: boolean;
}

/** A phone signed in as `account`, whose sign-in by default has to be renewed before anything goes out. */
function setUp({ need = "required", token = null, account = "me", result = "refreshed", duringRefresh, canRefresh = true }: SetUpOptions = {}) {
  const state: PhoneState = { token, account, org: "org1", need };
  const refresh = vi.fn(async () => {
    await duringRefresh?.(state);
    if (result === "refreshed" && state.account === account) {
      state.token = "new";
      state.need = "none";
    }
    if (result === "signed_out") {
      state.account = null;
      state.token = null;
      state.need = "none";
    }
    return result;
  });
  const renewalNeed = vi.fn(async () => state.need);
  configurePlatform({
    baseURL: "https://api.test",
    tokenStore: {
      get: () => state.token,
      set: (value) => {
        state.token = value;
      },
      clear: () => {
        state.token = null;
        state.need = "none";
      },
      renewalNeed,
    },
    orgStore: { get: () => state.org },
    isOnLogin: () => false,
    refreshSession: canRefresh ? refresh : undefined,
    currentAccount: () => state.account,
  });
  return { state, refresh, renewalNeed };
}

const sentTokens = () => sent.map((config) => config.headers.Authorization);

const ok: AxiosAdapter = async (config) => {
  sent.push(config);
  return { data: null, status: 200, statusText: "", headers: {}, config };
};

function unauthorized(config: InternalAxiosRequestConfig): AxiosError {
  return new AxiosError("401", AxiosError.ERR_BAD_REQUEST, config, null, { data: null, status: 401, statusText: "", headers: {}, config });
}

function switchAccount(state: PhoneState): void {
  state.account = "someone else";
  state.token = "theirs";
  state.need = "none";
}

function afterMicrotasks(count: number, run: () => void): void {
  let waited = Promise.resolve();
  for (let i = 0; i < count; i += 1) waited = waited.then(() => {});
  void waited.then(run);
}

/** Enough steps to put the switch before, between and after each of the client's own. */
const MICROTASKS = Array.from({ length: 16 }, (_, count) => count);

beforeEach(() => {
  sent = [];
  api.defaults.adapter = ok;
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
    expect(sentTokens()).toEqual(["Bearer new"]);
  });

  it("shares one renewal with the requests waiting beside it", async () => {
    const { refresh } = setUp();
    await Promise.all([api.get("/recipes"), api.get("/recipes/r1")]);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(sentTokens()).toEqual(["Bearer new", "Bearer new"]);
  });

  it("isn't sent as a stranger's when the renewal it can't do without gets no answer, and reads as no response", async () => {
    const { refresh } = setUp({ result: "unavailable" });
    const error = await api.get("/recipes").catch((caught: unknown) => caught);
    expect(error).toMatchObject({ code: "ERR_NETWORK" });
    expect(error).not.toHaveProperty("response.status");
    // The next one, soon after, doesn't ask the server again.
    await expect(api.get("/recipes")).rejects.toThrow();
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(sent).toEqual([]);
  });

  it("goes with the token it has when that still works and the renewal gets no answer", async () => {
    const { refresh } = setUp({ need: "due", token: "old", result: "unavailable" });
    await api.get("/recipes");
    await api.get("/recipes");
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(sentTokens()).toEqual(["Bearer old", "Bearer old"]);
  });

  it("isn't sent when the token runs out while the renewal gets no answer", async () => {
    setUp({
      need: "due",
      token: "old",
      result: "unavailable",
      duringRefresh: (state) => {
        state.need = "required";
      },
    });
    await expect(api.get("/recipes")).rejects.toMatchObject({ code: "ERR_NETWORK" });
    expect(sent).toEqual([]);
  });

  it("is cancelled when the server ends the sign-in it was waiting for", async () => {
    setUp({ result: "signed_out" });
    const error = await api.get("/recipes").catch((caught: unknown) => caught);
    expect(isCancel(error)).toBe(true);
    expect(sent).toEqual([]);
  });

  it.each<[string, SessionRefreshResult]>([
    ["succeeds", "refreshed"],
    ["gets no answer", "unavailable"],
  ])("is cancelled when its account signs out while it waits and the renewal %s", async (_, result) => {
    setUp({
      result,
      duringRefresh: (state) => {
        state.account = null;
        state.token = null;
        state.need = "none";
      },
    });
    const error = await api.post("/recipes", {}).catch((caught: unknown) => caught);
    expect(isCancel(error)).toBe(true);
    expect(sent).toEqual([]);
  });

  it("isn't sent for someone who signed in while it waited", async () => {
    setUp({ duringRefresh: switchAccount });
    await expect(api.post("/recipes", {})).rejects.toThrow("The sign-in changed");
    expect(sent).toEqual([]);
  });

  it.each(MICROTASKS)("never goes with another account's token, however closely the switch follows (%i)", async (count) => {
    const { state } = setUp({
      duringRefresh: (current) => afterMicrotasks(count, () => switchAccount(current)),
    });
    const error = await api.post("/recipes", {}).then(
      () => null,
      (caught: unknown) => caught,
    );
    await vi.waitFor(() => expect(state.account).toBe("someone else"));
    expect(sentTokens().filter((token) => token !== "Bearer new")).toEqual([]);
    if (sent.length === 0) expect(isCancel(error)).toBe(true);
  });

  it("goes out for someone who was signed out from the start", async () => {
    const { refresh } = setUp({ need: "none", account: null });
    await api.get("/recipes");
    expect(refresh).not.toHaveBeenCalled();
    expect(sentTokens()).toEqual([undefined]);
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
    const { renewalNeed } = setUp();
    await api.post(url, {});
    expect(renewalNeed).not.toHaveBeenCalled();
    expect(sent).toHaveLength(1);
  });

  it("doesn't hold up a request that brings its own Authorization", async () => {
    const { renewalNeed } = setUp();
    await api.get("/recipes", { headers: { Authorization: "Bearer its-own" } });
    expect(renewalNeed).not.toHaveBeenCalled();
    expect(sentTokens()).toEqual(["Bearer its-own"]);
  });

  it("doesn't hold up anything on a platform that has no way to renew", async () => {
    const { renewalNeed } = setUp({ canRefresh: false });
    await api.get("/recipes");
    expect(renewalNeed).not.toHaveBeenCalled();
    expect(sent).toHaveLength(1);
  });
});

describe("a 401 on one request while another's renewal is on its way", () => {
  it("shares that renewal, and is sent again with the new token", async () => {
    let finishRefresh: () => void = () => {};
    const { state, refresh } = setUp({
      need: "none",
      token: "old",
      duringRefresh: () => new Promise<void>((resolve) => (finishRefresh = resolve)),
    });
    let refuseFirst: () => void = () => {};
    api.defaults.adapter = async (config) => {
      if (config.url !== "/a" || config.headers.Authorization !== "Bearer old") return ok(config);
      sent.push(config);
      return new Promise((_, reject) => {
        refuseFirst = () => reject(unauthorized(config));
      });
    };
    const first = api.get("/a");
    await vi.waitFor(() => expect(sent).toHaveLength(1));

    state.need = "due";
    const second = api.get("/b");
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    refuseFirst();
    // Long enough for the 401 to be handled while the renewal is still out.
    await new Promise<void>((resolve) => afterMicrotasks(20, resolve));
    finishRefresh();
    await Promise.all([first, second]);

    expect(refresh).toHaveBeenCalledTimes(1);
    const tokensFor = (url: string) => sent.filter((config) => config.url === url).map((config) => config.headers.Authorization);
    expect(tokensFor("/a")).toEqual(["Bearer old", "Bearer new"]);
    expect(tokensFor("/b")).toEqual(["Bearer new"]);
  });

  it.each(MICROTASKS)("is never sent again with another account's token, however closely the switch follows (%i)", async (count) => {
    const { state } = setUp({
      need: "none",
      token: "old",
      duringRefresh: (current) => afterMicrotasks(count, () => switchAccount(current)),
    });
    api.defaults.adapter = async (config) => {
      if (config.headers.Authorization !== "Bearer old") return ok(config);
      sent.push(config);
      throw unauthorized(config);
    };
    await api.post("/recipes", {}).catch(() => {});
    await vi.waitFor(() => expect(state.account).toBe("someone else"));
    expect(sentTokens()).not.toContain("Bearer theirs");
  });
});
