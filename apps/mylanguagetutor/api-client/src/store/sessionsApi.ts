import { tutorBaseApi } from "./tutorBaseApi";
import { TURNSTILE_TOKEN_HEADER } from "../constants/turnstileHeader";
import type { SessionCreateArgs } from "../types/tutor/session-create-args";
import type { TutorSession } from "../types/tutor/tutor-session";
import type { TutorSessionDetail } from "../types/tutor/tutor-session-detail";
import type { TutorSessionList } from "../types/tutor/tutor-session-list";

/** The most the backend returns in one page of GET /sessions. */
export const SESSION_LIST_PAGE_SIZE = 100;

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
      invalidatesTags: ["Sessions"],
    }),
    endSession: build.mutation<TutorSession, string>({
      query: (sessionId) => ({ url: `/sessions/${sessionId}/end`, method: "POST" }),
      invalidatesTags: ["Sessions"],
    }),
    listSessions: build.query<TutorSessionList, void>({
      query: () => ({ url: "/sessions", method: "GET", params: { limit: SESSION_LIST_PAGE_SIZE } }),
      providesTags: ["Sessions"],
    }),
    getSession: build.query<TutorSessionDetail, string>({
      query: (sessionId) => ({ url: `/sessions/${sessionId}`, method: "GET" }),
      providesTags: ["Sessions"],
    }),
    deleteSession: build.mutation<void, string>({
      query: (sessionId) => ({ url: `/sessions/${sessionId}`, method: "DELETE" }),
      invalidatesTags: ["Sessions"],
    }),
  }),
});

export const {
  useCreateSessionMutation,
  useEndSessionMutation,
  useListSessionsQuery,
  useGetSessionQuery,
  useDeleteSessionMutation,
} = sessionsApi;
