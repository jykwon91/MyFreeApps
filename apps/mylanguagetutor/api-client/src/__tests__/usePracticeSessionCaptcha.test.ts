// @vitest-environment jsdom
import { createElement, useState, type ReactNode } from "react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SESSION_CAPTCHA_FAILED, SESSION_CAPTCHA_PENDING, SESSION_CREATE_FAILED, SESSION_NOT_FOUND } from "../constants/turnFailureCodes";
import { TURN_ERROR_COPY } from "../constants/turnErrorCopy";
import { TurnRequestError } from "../errors/TurnRequestError";
import { usePracticeSession } from "../hooks/usePracticeSession";
import type { StreamTurnFn } from "../types/stream/stream-turn-fn";
import type { StreamTurnOptions } from "../types/stream/stream-turn-options";
import type { UsageToday } from "../types/tutor/usage-today";

const createSession = vi.fn();
const streamTurn = vi.fn<StreamTurnFn>();

vi.mock("../store/sessionsApi", () => ({
  useCreateSessionMutation: () => [createSession],
}));

const BUDGET_LEFT: UsageToday = { remaining_fraction: 0.6, cap_reached: false, tutor_available: true, session_limit_reached: false };

vi.mock("../store/usageApi", () => ({
  useGetUsageTodayQuery: () => ({ isSuccess: true, isFetching: false, startedTimeStamp: 0, data: BUDGET_LEFT }),
  usageApiUtil: { invalidateTags: () => ({ type: "usage/invalidated" }) },
}));

const store = configureStore({ reducer: () => ({}) });

function wrapper({ children }: { children: ReactNode }) {
  return createElement(Provider, { store, children });
}

const FINISHED_TURN = async ({ onEvent }: StreamTurnOptions) => {
  onEvent({ type: "reply.done" });
  onEvent({ type: "done", status: "complete", remainingFraction: 0.9 });
};

function setup(captcha: { token: string; isReady: boolean }) {
  const reset = vi.fn();
  const hook = renderHook(
    () =>
      usePracticeSession({
        languageCode: "es",
        ttsLocale: "es-MX",
        scenarioSlug: "cafe",
        level: "beginner",
        sessionCaptcha: { ...captcha, reset },
        streamTurn,
        speak: vi.fn(),
        stopSpeaking: vi.fn(),
        speakAll: vi.fn(),
      }),
    { wrapper },
  );
  return { ...hook, reset };
}

const refusal = (detail: string, status = 400) => ({ unwrap: () => Promise.reject({ status, data: { detail } }) });

describe("usePracticeSession session-start Turnstile", () => {
  beforeEach(() => {
    createSession.mockReset();
    streamTurn.mockReset();
    streamTurn.mockImplementation(FINISHED_TURN);
    createSession.mockReturnValue({ unwrap: () => Promise.resolve({ id: "s1" }) });
  });

  it("sends the token with the session request and spends it", async () => {
    const { result, reset } = setup({ token: "tok-1", isReady: true });

    act(() => result.current.send("hola"));

    await waitFor(() => expect(result.current.requestPhase).toBe("idle"));
    expect(createSession).toHaveBeenCalledWith({
      body: { language_code: "es", scenario_slug: "cafe", level: "beginner" },
      turnstileToken: "tok-1",
    });
    expect(reset).toHaveBeenCalledTimes(1);
    expect(result.current.sessionId).toBe("s1");
  });

  it("can't start until the check is done", () => {
    expect(setup({ token: "", isReady: false }).result.current.canStart).toBe(false);
    expect(setup({ token: "tok-1", isReady: true }).result.current.canStart).toBe(true);
  });

  it("can keep going once a conversation exists, though the spent token is gone, and needs a new check if it's lost", async () => {
    streamTurn.mockImplementationOnce(async () => {
      throw new TurnRequestError(404, SESSION_NOT_FOUND);
    });
    // As the platforms' own check does: a spent token is dropped, and the check starts over.
    const { result } = renderHook(
      () => {
        const [captcha, setCaptcha] = useState({ token: "tok-1", isReady: true });
        return usePracticeSession({
          languageCode: "es",
          ttsLocale: "es-MX",
          scenarioSlug: "cafe",
          level: "beginner",
          sessionCaptcha: { ...captcha, reset: () => setCaptcha({ token: "", isReady: false }) },
          streamTurn,
          speak: vi.fn(),
          stopSpeaking: vi.fn(),
          speakAll: vi.fn(),
        });
      },
      { wrapper },
    );
    expect(result.current.canStart).toBe(true);

    act(() => result.current.send("hola"));

    // The session is created and its token spent; the server then no longer knows the session.
    await waitFor(() => expect(result.current.failure?.code).toBe(SESSION_NOT_FOUND));
    expect(createSession).toHaveBeenCalledTimes(1);
    expect(result.current.sessionId).toBeNull();
    expect(result.current.canStart).toBe(false);
  });

  it("stays startable while the conversation exists, whatever the check says", async () => {
    const { result } = renderHook(
      () => {
        const [captcha, setCaptcha] = useState({ token: "tok-1", isReady: true });
        return usePracticeSession({
          languageCode: "es",
          ttsLocale: "es-MX",
          scenarioSlug: "cafe",
          level: "beginner",
          sessionCaptcha: { ...captcha, reset: () => setCaptcha({ token: "", isReady: false }) },
          streamTurn,
          speak: vi.fn(),
          stopSpeaking: vi.fn(),
          speakAll: vi.fn(),
        });
      },
      { wrapper },
    );

    act(() => result.current.send("hola"));

    await waitFor(() => expect(result.current.sessionId).toBe("s1"));
    expect(result.current.canStart).toBe(true);
  });

  it("asks for the check first when it isn't done, without calling the server or spending anything", async () => {
    const { result, reset } = setup({ token: "", isReady: false });

    act(() => result.current.send("hola"));

    await waitFor(() => expect(result.current.failure?.code).toBe(SESSION_CAPTCHA_PENDING));
    expect(result.current.failure?.retryable).toBe(true);
    expect(createSession).not.toHaveBeenCalled();
    expect(reset).not.toHaveBeenCalled();
    expect(result.current.entries).toEqual([]);
    expect(TURN_ERROR_COPY[SESSION_CAPTCHA_PENDING]).toBeTruthy();
  });

  it.each(["Captcha token required", "captcha_verification_failed", "captcha_expired_please_retry"])(
    "a refused token (%s) says so and starts a fresh check",
    async (detail) => {
      createSession.mockReturnValue(refusal(detail));
      const { result, reset } = setup({ token: "tok-1", isReady: true });

      act(() => result.current.send("hola"));

      await waitFor(() => expect(result.current.failure?.code).toBe(SESSION_CAPTCHA_FAILED));
      expect(result.current.failure?.retryable).toBe(true);
      expect(reset).toHaveBeenCalledTimes(1);
    },
  );

  it("any other failure to start stays the generic one, and still spends the token", async () => {
    createSession.mockReturnValue(refusal("captcha_service_misconfigured", 503));
    const { result, reset } = setup({ token: "tok-1", isReady: true });

    act(() => result.current.send("hola"));

    await waitFor(() => expect(result.current.failure?.code).toBe(SESSION_CREATE_FAILED));
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it("a later turn in the same conversation needs no new check", async () => {
    const { result } = setup({ token: "tok-1", isReady: true });
    act(() => result.current.send("hola"));
    await waitFor(() => expect(result.current.requestPhase).toBe("idle"));

    act(() => result.current.send("adiós"));
    await waitFor(() => expect(streamTurn).toHaveBeenCalledTimes(2));

    expect(createSession).toHaveBeenCalledTimes(1);
  });
});
