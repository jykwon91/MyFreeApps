import { REFRESH_COOLDOWN_MS } from "@platform/core/constants/sessionRefresh";
import api from "@platform/core/lib/api";
import { _resetSessionRefreshForTests } from "@platform/core/lib/session-refresh";
import { _resetPlatformForTests, configurePlatform } from "@platform/core/platform/configurePlatform";
import { axiosBaseQuery } from "@platform/core/store/baseQuery";
import { isCancelledRequest } from "@platform/core/utils/isCancelledRequest";
import { isCancel } from "axios";
import { createMobileSession } from "../auth/createMobileSession";
import type { MobileSession } from "../types/MobileSession";
import { accessTokenLasting } from "../../test-support/accessTokenLasting";
import { serve } from "../../test-support/fakeServer";
import { storedItems } from "../../test-support/memorySecureStore";
import { storeSession, tokens } from "../../test-support/storedSession";
import type { FakeReply } from "../../test-support/types/FakeReply";
import type { SentRequest } from "../../test-support/types/SentRequest";

jest.mock("expo-secure-store", () => jest.requireActual("../../test-support/memorySecureStore"));
jest.mock("expo-application", () => jest.requireActual("../../test-support/fakeApplication"));
jest.mock("expo-device", () => ({ deviceName: "Test Phone", modelName: "Pixel" }));

const LIFETIME_MS = 30 * 60 * 1000;
const ABOUT_TO_RUN_OUT_MS = LIFETIME_MS - 20_000;
const RUN_OUT_MS = LIFETIME_MS + 60_000;
const NO_ANSWER: FakeReply = { status: 503 };
const REFUSED: FakeReply = { status: 401, data: { detail: "refresh_invalid" } };

const realNow = Date.now.bind(Date);
let later = 0;
let issued = 0;

const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function signedInReply(): FakeReply {
  issued += 1;
  return { status: 200, data: { ...tokens(issued), access_token: accessTokenLasting(LIFETIME_MS / 1000, `a${issued}`) } };
}

/** The backend, with refreshes answered by `refresh`, or held until `answerRefresh` when there's none. */
function backend(refresh?: () => FakeReply) {
  let answerRefresh: (reply: FakeReply) => void = () => {};
  const sent: SentRequest[] = serve({
    "POST /auth/mobile/login": signedInReply,
    "POST /auth/mobile/logout": () => ({ status: 204 }),
    "POST /auth/mobile/refresh": refresh ?? (() => new Promise<FakeReply>((resolve) => (answerRefresh = resolve))),
    "GET /recipes": () => ({ status: 200, data: [] }),
  });
  return {
    answerRefresh: (reply: FakeReply) => answerRefresh(reply),
    refreshes: () => sent.filter(({ route }) => route === "POST /auth/mobile/refresh").length,
    asked: () => sent.filter(({ route }) => route === "GET /recipes").map(({ authorization }) => authorization),
  };
}

function newSession(): MobileSession {
  const session = createMobileSession();
  configurePlatform({
    baseURL: "https://api.test",
    tokenStore: session.tokenStore,
    orgStore: { get: () => null },
    isOnLogin: () => false,
    refreshSession: session.refreshSession,
    currentAccount: session.currentAccount,
  });
  return session;
}

async function signedIn(email = "first@example.com"): Promise<MobileSession> {
  const session = newSession();
  await session.start();
  await session.signIn({ email, password: "p" });
  return session;
}

/** Asks for the list, and says how that went without leaving a rejection unhandled. */
const askForRecipes = () =>
  api.get("/recipes").then(
    () => "answered" as const,
    (error: unknown) => error,
  );

beforeEach(() => {
  later = 0;
  issued = 0;
  storedItems.clear();
  _resetPlatformForTests();
  _resetSessionRefreshForTests();
  jest.spyOn(Date, "now").mockImplementation(() => realNow() + later);
  jest.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("a request waiting for a renewal while the sign-in changes", () => {
  it("is cancelled when its account signs out and another signs in", async () => {
    const server = backend();
    const session = await signedIn();
    later = RUN_OUT_MS;
    const waiting = askForRecipes();
    await settle();

    await session.signOut();
    await session.signIn({ email: "second@example.com", password: "p" });
    const theirs = session.tokenStore.get();
    server.answerRefresh(signedInReply());

    expect(isCancel(await waiting)).toBe(true);
    expect(server.asked()).toEqual([]);
    expect(session.getState()).toMatchObject({ status: "signedIn", email: "second@example.com" });
    expect(session.tokenStore.get()).toBe(theirs);
    await expect(askForRecipes()).resolves.toBe("answered");
    expect(server.asked()).toEqual([`Bearer ${theirs}`]);
  });

  it.each([
    ["the renewal then succeeds", signedInReply],
    ["the renewal then gets no answer", () => NO_ANSWER],
  ])("is cancelled, not sent as a stranger's, when its account signs out and %s", async (_, reply) => {
    const server = backend();
    const session = await signedIn();
    later = RUN_OUT_MS;
    const waiting = askForRecipes();
    await settle();

    await session.signOut();
    server.answerRefresh(reply());

    expect(isCancel(await waiting)).toBe(true);
    expect(server.asked()).toEqual([]);
    expect(session.getState().status).toBe("signedOut");
  });

  it("is cancelled when the server ends the sign-in instead of renewing it", async () => {
    const server = backend(() => REFUSED);
    const session = await signedIn();
    later = RUN_OUT_MS;

    expect(isCancel(await askForRecipes())).toBe(true);
    expect(server.asked()).toEqual([]);
    expect(session.getState()).toMatchObject({ status: "signedOut", endedByServer: true });
  });

  it("reads as cancelled to a screen, whether it was sent directly or through the store", async () => {
    backend(() => REFUSED);
    await signedIn();
    later = RUN_OUT_MS;
    const direct = await askForRecipes();
    expect(isCancelledRequest(direct)).toBe(true);

    await signedIn();
    later += RUN_OUT_MS;
    const stored = await axiosBaseQuery({ url: "/recipes" }, { signal: new AbortController().signal } as never, {});
    expect(isCancelledRequest(stored.error)).toBe(true);
  });

  it("is cancelled when a stored sign-in turns out at launch to have ended", async () => {
    const server = backend(() => REFUSED);
    storeSession();
    newSession();

    expect(isCancel(await askForRecipes())).toBe(true);
    expect(server.asked()).toEqual([]);
  });

  it("still goes out for someone who was signed out from the start", async () => {
    const server = backend();
    newSession();

    await expect(askForRecipes()).resolves.toBe("answered");
    expect(server.asked()).toEqual([undefined]);
    expect(server.refreshes()).toBe(0);
  });
});

describe("a renewal that gets no answer", () => {
  it("doesn't stop a request whose token is only about to run out", async () => {
    const server = backend(() => NO_ANSWER);
    const session = await signedIn();
    const current = session.tokenStore.get();
    later = ABOUT_TO_RUN_OUT_MS;

    await expect(askForRecipes()).resolves.toBe("answered");
    // Soon after, the next one goes at once, without asking the server again.
    await expect(askForRecipes()).resolves.toBe("answered");
    expect(server.asked()).toEqual([`Bearer ${current}`, `Bearer ${current}`]);
    expect(server.refreshes()).toBe(1);
  });

  it("stops one whose token has run out, which reads as no response", async () => {
    const server = backend(() => NO_ANSWER);
    await signedIn();
    later = RUN_OUT_MS;

    const outcome = await askForRecipes();

    expect(outcome).toMatchObject({ code: "ERR_NETWORK" });
    expect(outcome).not.toHaveProperty("response.status");
    expect(server.asked()).toEqual([]);
  });

  it("stops one whose token ran out while the renewal was on its way", async () => {
    const server = backend();
    await signedIn();
    later = ABOUT_TO_RUN_OUT_MS;
    const waiting = askForRecipes();
    await settle();

    later = RUN_OUT_MS;
    server.answerRefresh(NO_ANSWER);

    expect(await waiting).toMatchObject({ code: "ERR_NETWORK" });
    expect(server.asked()).toEqual([]);
  });

  it("is tried again once the cooldown is over", async () => {
    let reply: () => FakeReply = () => NO_ANSWER;
    const server = backend(() => reply());
    const session = await signedIn();
    later = RUN_OUT_MS;
    await askForRecipes();
    reply = signedInReply;

    later += REFRESH_COOLDOWN_MS - 1000;
    expect(await askForRecipes()).toMatchObject({ code: "ERR_NETWORK" });
    expect(server.refreshes()).toBe(1);

    later += 2000;
    await expect(askForRecipes()).resolves.toBe("answered");
    expect(server.refreshes()).toBe(2);
    expect(server.asked()).toEqual([`Bearer ${session.tokenStore.get()}`]);
  });
});
