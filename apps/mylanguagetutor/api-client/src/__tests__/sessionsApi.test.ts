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
