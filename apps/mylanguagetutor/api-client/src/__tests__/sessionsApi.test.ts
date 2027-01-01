import { configureStore } from "@reduxjs/toolkit";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { sessionsApi } from "../store/sessionsApi";
import { tutorBaseApi } from "../store/tutorBaseApi";
import type { SessionCreateArgs } from "../types/tutor/session-create-args";

const request = vi.hoisted(() => vi.fn());

vi.mock("@platform/core/store/baseQuery", () => ({
  axiosBaseQuery: async (args: unknown) => {
    request(args);
    return { data: { id: "s1" } };
  },
}));

const BODY: SessionCreateArgs["body"] = { language_code: "es", scenario_slug: "cafe", level: "beginner" };

async function create(args: SessionCreateArgs) {
  const store = configureStore({
    reducer: { [tutorBaseApi.reducerPath]: tutorBaseApi.reducer },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(tutorBaseApi.middleware),
  });
  await store.dispatch(sessionsApi.endpoints.createSession.initiate(args)).unwrap();
  return request.mock.calls[0][0];
}

describe("createSession", () => {
  beforeEach(() => request.mockReset());

  it("sends the Turnstile token in X-Turnstile-Token", async () => {
    expect(await create({ body: BODY, turnstileToken: "tok-1" })).toMatchObject({
      url: "/sessions",
      method: "POST",
      data: BODY,
      headers: { "X-Turnstile-Token": "tok-1" },
    });
  });

  it("sends no header when the app has no site key", async () => {
    expect((await create({ body: BODY, turnstileToken: "" })).headers).toBeUndefined();
  });
});

describe("history endpoints", () => {
  beforeEach(() => request.mockReset());

  function newStore() {
    return configureStore({
      reducer: { [tutorBaseApi.reducerPath]: tutorBaseApi.reducer },
      middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(tutorBaseApi.middleware),
    });
  }

  it("lists the newest page, reads one session, and deletes one", async () => {
    const store = newStore();
    await store.dispatch(sessionsApi.endpoints.listSessions.initiate()).unwrap();
    await store.dispatch(sessionsApi.endpoints.getSession.initiate("s1")).unwrap();
    await store.dispatch(sessionsApi.endpoints.deleteSession.initiate("s1")).unwrap();
    expect(request.mock.calls.map(([args]) => [args.method, args.url, args.params])).toEqual(
      expect.arrayContaining([
        ["GET", "/sessions", { limit: 100 }],
        ["GET", "/sessions/s1", undefined],
        ["DELETE", "/sessions/s1", undefined],
      ]),
    );
  });

  it("refreshes the list after a conversation is deleted", async () => {
    const store = newStore();
    await store.dispatch(sessionsApi.endpoints.listSessions.initiate()).unwrap();
    await store.dispatch(sessionsApi.endpoints.deleteSession.initiate("s1")).unwrap();
    await vi.waitFor(() => expect(request.mock.calls.filter(([args]) => args.url === "/sessions" && args.method === "GET")).toHaveLength(2));
  });
});
