import { tutorBaseApi } from "./tutorBaseApi";
import { TURNSTILE_TOKEN_HEADER } from "../constants/turnstileHeader";
import type { SessionCreateArgs } from "../types/tutor/session-create-args";
import type { TutorSession } from "../types/tutor/tutor-session";

// Practice sessions. Turns stream over SSE (features/tutor-stream), not here.
export const sessionsApi = tutorBaseApi.injectEndpoints({
  endpoints: (build) => ({
    createSession: build.mutation<TutorSession, SessionCreateArgs>({
      query: ({ body, turnstileToken }) => ({
        url: "/sessions",
        method: "POST",
        data: body,
        // Sent only with a token: an app built with no site key has none, and the backend then skips the check.
        headers: turnstileToken ? { [TURNSTILE_TOKEN_HEADER]: turnstileToken } : undefined,
      }),
    }),
    endSession: build.mutation<TutorSession, string>({
      query: (sessionId) => ({ url: `/sessions/${sessionId}/end`, method: "POST" }),
    }),
  }),
});

export const { useCreateSessionMutation, useEndSessionMutation } = sessionsApi;
