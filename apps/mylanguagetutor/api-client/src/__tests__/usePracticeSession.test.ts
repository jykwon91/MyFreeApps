// @vitest-environment jsdom
// renderHook needs a DOM; the package's own code still runs DOM-free in every other test.
import { createElement, type ReactNode } from "react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NORMAL_RATE, SLOW_RATE } from "../constants/speechRates";
import { RESUMED_TURN_SILENCE_MS } from "../constants/turnRequest";
import { TurnRequestError } from "../errors/TurnRequestError";
import { usePracticeSession } from "../hooks/usePracticeSession";
import { nextUtcMidnight } from "../utils/nextUtcMidnight";
import type { UsageToday } from "../types/tutor/usage-today";
import type { UsageRequestState } from "../types/session/usage-request-state";
import type { StreamTurnFn } from "../types/stream/stream-turn-fn";
import type { StreamTurnOptions } from "../types/stream/stream-turn-options";
import type { TurnStreamEvent } from "../types/tutor/turn-stream-event";

const createSession = vi.fn();
const streamTurn = vi.fn<StreamTurnFn>();

vi.mock("../store/sessionsApi", () => ({
  useCreateSessionMutation: () => [createSession],
}));

const BUDGET_LEFT: UsageToday = { remaining_fraction: 0.6, cap_reached: false, tutor_available: true, session_limit_reached: false };
const USED_UP: UsageToday = { remaining_fraction: 0, cap_reached: true, tutor_available: true, session_limit_reached: false };

/** What GET /usage/today has answered, as the hook's usage query reports it. */
let usage: UsageRequestState & { data?: UsageToday } = { isSuccess: false, isFetching: false };
/** The session id each render asked usage about (undefined before the conversation exists). */
const usageSessionIds: (string | undefined)[] = [];

vi.mock("../store/usageApi", () => ({
  useGetUsageTodayQuery: (sessionId?: string) => {
    usageSessionIds.push(sessionId);
    return usage;
  },
  usageApiUtil: { invalidateTags: () => ({ type: "usage/invalidated" }) },
}));

/** Usage answered by a request sent at ``startedTimeStamp``. */
function answered(data: UsageToday, startedTimeStamp: number) {
  return { isSuccess: true, isFetching: false, startedTimeStamp, data };
}

/** Just after the next daily reset, as seen from now. */
function afterReset(): number {
  return nextUtcMidnight(new Date()).getTime() + 1000;
}

const store = configureStore({ reducer: () => ({}) });

function wrapper({ children }: { children: ReactNode }) {
  return createElement(Provider, { store, children });
}

function emitting(events: TurnStreamEvent[]) {
  return async ({ onEvent }: StreamTurnOptions) => {
    for (const event of events) onEvent(event);
  };
}

const COMPLETE_TURN: TurnStreamEvent[] = [
  { type: "turn.started", turnId: "t1", seq: 1 },
  { type: "reply.delta", text: "¡Hola! ¿Qué " },
  { type: "reply.delta", text: "quieres?" },
  { type: "reply.done" },
  {
    type: "corrections",
    payload: {
      items: [],
      retry_prompt: "Try: Quiero un café.",
      translation: "Hi! What do you want?",
      scenario_state: { goals_met: [0], complete: false },
    },
  },
  { type: "done", status: "complete", remainingFraction: 0.9 },
];

interface CaptchaState {
  token: string;
  isReady: boolean;
}

/** No site key: the check is off, the token empty, and a session starts without one. */
const CAPTCHA_OFF: CaptchaState = { token: "", isReady: true };

function setup(captcha: CaptchaState = CAPTCHA_OFF) {
  const resetCaptcha = vi.fn();
  const speak = vi.fn();
  const stopSpeaking = vi.fn();
  const speakAll = vi.fn();
  const hook = renderHook(
    () =>
      usePracticeSession({
        languageCode: "es",
        ttsLocale: "es-MX",
        scenarioSlug: "cafe",
        level: "beginner",
        sessionCaptcha: { ...captcha, reset: resetCaptcha },
        streamTurn,
        speak,
        stopSpeaking,
        speakAll,
      }),
    { wrapper },
  );
  return { ...hook, speak, stopSpeaking, speakAll, resetCaptcha };
}

describe("usePracticeSession", () => {
  beforeEach(() => {
    createSession.mockReset();
    streamTurn.mockReset();
    usage = answered(BUDGET_LEFT, Date.now());
    createSession.mockReturnValue({ unwrap: () => Promise.resolve({ id: "s1" }) });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /** Fakes the timers ``resume`` counts silence with; ``waitFor`` needs real ones back. */
  function fakeSilenceClock() {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  }

  /**
   * Freezes the clock (only ``Date``, so ``waitFor`` still works) a moment after the usage the hook
   * starts with was read, so a refusal is always stamped later than that usage. On the real clock both
   * can land in the same millisecond, and usage then counts as asked after the refusal.
   */
  function freezeClockAfterInitialUsage() {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-20T15:00:00Z") });
    usage = answered(BUDGET_LEFT, Date.now());
    vi.setSystemTime(Date.now() + 1);
  }

  function wait(ms: number) {
    act(() => vi.advanceTimersByTime(ms));
  }

  it("streams a turn: reply text, spoken sentences, corrections, goals", async () => {
    streamTurn.mockImplementation(emitting(COMPLETE_TURN));
    const { result, speak, stopSpeaking } = setup();

    act(() => result.current.send("  hola  "));

    await waitFor(() => expect(result.current.requestPhase).toBe("idle"));
    expect(createSession).toHaveBeenCalledWith({
      body: { language_code: "es", scenario_slug: "cafe", level: "beginner" },
      turnstileToken: "",
    });
    expect(streamTurn.mock.calls[0][0]).toMatchObject({ sessionId: "s1", text: "hola" });
    expect(stopSpeaking).toHaveBeenCalled();
    const [entry] = result.current.entries;
    expect(entry).toMatchObject({
      learnerText: "hola",
      replyText: "¡Hola! ¿Qué quieres?",
      translation: "Hi! What do you want?",
      retryPrompt: "Try: Quiero un café.",
      status: "complete",
    });
    expect(speak.mock.calls).toEqual([["¡Hola!"], ["¿Qué quieres?"]]);
    expect(result.current.scenarioState.goals_met).toEqual([0]);
    expect(result.current.failure).toBeNull();
    expect(result.current.sessionId).toBe("s1");
  });

  it("reuses the session for the next turn", async () => {
    streamTurn.mockImplementation(emitting(COMPLETE_TURN));
    const { result } = setup();

    act(() => result.current.send("hola"));
    await waitFor(() => expect(result.current.requestPhase).toBe("idle"));
    act(() => result.current.send("un café"));
    await waitFor(() => expect(result.current.entries).toHaveLength(2));
    await waitFor(() => expect(result.current.requestPhase).toBe("idle"));

    expect(createSession).toHaveBeenCalledTimes(1);
  });

  it("blocks on the daily limit and keeps the learner's words, unanswered", async () => {
    streamTurn.mockRejectedValue(new TurnRequestError(429, "daily_limit_reached"));
    const { result } = setup();

    act(() => result.current.send("hola"));

    await waitFor(() => expect(result.current.block).toBe("daily_limit"));
    await waitFor(() => expect(result.current.requestPhase).toBe("idle"));
    expect(result.current.entries).toHaveLength(1);
    expect(result.current.entries[0]).toMatchObject({ learnerText: "hola", replyText: "", status: "failed" });
    // Nothing can be sent until the budget is back, so "Try again" isn't offered yet.
    expect(result.current.failure).toEqual({
      code: "daily_limit_reached",
      text: "hola",
      retryable: false,
      entryKey: result.current.entries[0].key,
    });

    act(() => result.current.retry());
    expect(streamTurn).toHaveBeenCalledTimes(1);
    expect(result.current.entries).toHaveLength(1);
    expect(result.current.failure?.text).toBe("hola");
  });

  it("asks usage about the conversation's next turn once the conversation exists", async () => {
    usageSessionIds.length = 0;
    streamTurn.mockImplementation(emitting(COMPLETE_TURN));
    const { result } = setup();
    expect(usageSessionIds[usageSessionIds.length - 1]).toBeUndefined();

    act(() => result.current.send("hola"));
    await waitFor(() => expect(result.current.requestPhase).toBe("idle"));

    expect(result.current.sessionId).toBe("s1");
    expect(usageSessionIds[usageSessionIds.length - 1]).toBe("s1");
  });

  it("blocks up front when today's usage says the budget is spent, and sends nothing", () => {
    usage = answered(USED_UP, Date.now());
    const { result } = setup();

    expect(result.current.block).toBe("daily_limit");
    act(() => result.current.send("hola"));
    expect(streamTurn).not.toHaveBeenCalled();
    expect(result.current.entries).toHaveLength(0);
  });

  it("keeps the daily-limit block while usage from before the reset still says a turn fits", async () => {
    streamTurn.mockRejectedValue(new TurnRequestError(429, "daily_limit_reached"));
    const { result, rerender } = setup();
    act(() => result.current.send("hola"));
    await waitFor(() => expect(result.current.block).toBe("daily_limit"));

    // Usage read before the refusal, or before budget was spent elsewhere, can say a turn fits.
    usage = answered(BUDGET_LEFT, Date.now());
    rerender();

    expect(result.current.block).toBe("daily_limit");
  });

  it("lifts the daily-limit block once usage fetched after the reset shows budget, and resends the kept words", async () => {
    streamTurn.mockRejectedValueOnce(new TurnRequestError(429, "daily_limit_reached"));
    const { result, rerender } = setup();
    act(() => result.current.send("hola"));
    await waitFor(() => expect(result.current.block).toBe("daily_limit"));
    await waitFor(() => expect(result.current.requestPhase).toBe("idle"));

    // A refetch sent after the reset that hasn't answered yet leaves the block up.
    usage = { ...answered(BUDGET_LEFT, afterReset()), isFetching: true };
    rerender();
    expect(result.current.block).toBe("daily_limit");

    usage = answered(BUDGET_LEFT, afterReset());
    rerender();
    await waitFor(() => expect(result.current.block).toBeNull());

    // A later refetch in flight keeps the answer it has: the block doesn't come back meanwhile.
    usage = { ...answered(BUDGET_LEFT, afterReset() + 1000), isFetching: true };
    rerender();
    expect(result.current.block).toBeNull();

    expect(result.current.failure?.retryable).toBe(true);
    streamTurn.mockImplementation(emitting(COMPLETE_TURN));
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.entries[0]?.status).toBe("complete"));
    expect(result.current.entries).toHaveLength(1);
    expect(streamTurn).toHaveBeenCalledTimes(2);
    expect(streamTurn.mock.calls[1][0].text).toBe("hola");
  });

  it("after the reset, usage that still says the budget is spent keeps the learner blocked", async () => {
    streamTurn.mockRejectedValue(new TurnRequestError(429, "daily_limit_reached"));
    const { result, rerender } = setup();
    act(() => result.current.send("hola"));
    await waitFor(() => expect(result.current.block).toBe("daily_limit"));

    usage = answered(USED_UP, afterReset());
    rerender();

    expect(result.current.block).toBe("daily_limit");
  });

  describe("at the daily reset", () => {
    afterEach(() => vi.useRealTimers());

    it("asks usage again while a daily-limit block is up, so the block can lift in place", () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"], now: new Date("2026-11-20T15:00:00Z") });
      const dispatch = vi.spyOn(store, "dispatch");
      usage = answered(USED_UP, Date.now());
      const { result } = setup();
      expect(result.current.block).toBe("daily_limit");

      act(() => vi.advanceTimersByTime(8 * 3_600_000));
      expect(dispatch).not.toHaveBeenCalled();
      act(() => vi.advanceTimersByTime(3_600_000 + 1000));
      expect(dispatch).toHaveBeenCalledWith({ type: "usage/invalidated" });
    });

    it("asks usage again while a tutor-unavailable block is up: the tutor's shared daily budget resets then too", () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"], now: new Date("2026-11-20T15:00:00Z") });
      const dispatch = vi.spyOn(store, "dispatch");
      usage = answered({ ...BUDGET_LEFT, tutor_available: false }, Date.now());
      const { result } = setup();
      expect(result.current.block).toBe("unavailable");

      act(() => vi.advanceTimersByTime(9 * 3_600_000 + 1000));
      expect(dispatch).toHaveBeenCalledWith({ type: "usage/invalidated" });
    });

    it("does not ask while nothing is blocked", () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"], now: new Date("2026-11-20T15:00:00Z") });
      const dispatch = vi.spyOn(store, "dispatch");
      setup();

      act(() => vi.advanceTimersByTime(24 * 3_600_000));
      expect(dispatch).not.toHaveBeenCalled();
    });
  });

  it("a block for the whole conversation stays, whatever usage says later", async () => {
    streamTurn.mockRejectedValue(new TurnRequestError(409, "session_ended"));
    const { result, rerender } = setup();
    act(() => result.current.send("hola"));
    await waitFor(() => expect(result.current.block).toBe("session_ended"));

    usage = answered(BUDGET_LEFT, afterReset());
    rerender();

    expect(result.current.block).toBe("session_ended");
  });

  it("a turn refused for the conversation's turn limit keeps the learner's words, with no retry", async () => {
    streamTurn.mockRejectedValue(new TurnRequestError(409, "session_turn_limit"));
    const { result } = setup();
    act(() => result.current.send("hola"));
    await waitFor(() => expect(result.current.block).toBe("session_limit"));

    expect(result.current.entries).toHaveLength(1);
    expect(result.current.entries[0]).toMatchObject({ learnerText: "hola", status: "failed" });
    expect(result.current.failure).toBeNull();
  });

  it("a turn refused because the conversation ended keeps the learner's words, with no retry", async () => {
    streamTurn.mockRejectedValue(new TurnRequestError(409, "session_ended"));
    const { result } = setup();
    act(() => result.current.send("hola"));
    await waitFor(() => expect(result.current.block).toBe("session_ended"));

    expect(result.current.entries).toHaveLength(1);
    expect(result.current.entries[0]).toMatchObject({ learnerText: "hola", replyText: "", status: "failed" });
    expect(result.current.failure).toBeNull();
  });

  it("a turn refused because the tutor is unavailable keeps the learner's words, to send once it's back", async () => {
    freezeClockAfterInitialUsage();
    streamTurn.mockRejectedValue(new TurnRequestError(503, "tutor_unavailable"));
    const { result } = setup();
    act(() => result.current.send("hola"));
    await waitFor(() => expect(result.current.block).toBe("unavailable"));
    await waitFor(() => expect(result.current.requestPhase).toBe("idle"));

    expect(result.current.entries).toHaveLength(1);
    expect(result.current.entries[0]).toMatchObject({ learnerText: "hola", replyText: "", status: "failed" });
    // Nothing can be sent while the tutor is away, so "Try again" isn't offered yet.
    expect(result.current.failure).toEqual({
      code: "tutor_unavailable",
      text: "hola",
      retryable: false,
      entryKey: result.current.entries[0].key,
    });
    act(() => result.current.retry());
    expect(streamTurn).toHaveBeenCalledTimes(1);
  });

  it("lifts the tutor-unavailable block once usage asked after the refusal says the tutor is back, and resends the kept words", async () => {
    freezeClockAfterInitialUsage();
    streamTurn.mockRejectedValueOnce(new TurnRequestError(503, "tutor_unavailable"));
    const { result, rerender } = setup();
    act(() => result.current.send("hola"));
    await waitFor(() => expect(result.current.block).toBe("unavailable"));
    await waitFor(() => expect(result.current.requestPhase).toBe("idle"));

    // Usage read before the refusal still says the tutor is on: that doesn't lift it.
    rerender();
    expect(result.current.block).toBe("unavailable");

    // Asked after the refusal, but not answered yet.
    usage = { ...answered(BUDGET_LEFT, Date.now() + 1000), isFetching: true };
    rerender();
    expect(result.current.block).toBe("unavailable");

    // Answered after the refusal: the tutor is still away.
    usage = answered({ ...BUDGET_LEFT, tutor_available: false }, Date.now() + 1000);
    rerender();
    expect(result.current.block).toBe("unavailable");

    usage = answered(BUDGET_LEFT, Date.now() + 2000);
    rerender();
    await waitFor(() => expect(result.current.block).toBeNull());
    expect(result.current.failure?.retryable).toBe(true);

    streamTurn.mockImplementation(emitting(COMPLETE_TURN));
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.entries[0]?.status).toBe("complete"));
    expect(result.current.entries).toHaveLength(1);
    expect(streamTurn).toHaveBeenCalledTimes(2);
    expect(streamTurn.mock.calls[1][0].text).toBe("hola");
  });

  it("blocks before the learner speaks once usage says the conversation is out of turns", () => {
    usage = answered({ ...BUDGET_LEFT, session_limit_reached: true }, Date.now());
    const { result } = setup();

    expect(result.current.block).toBe("session_limit");
    act(() => result.current.send("hola"));
    expect(streamTurn).not.toHaveBeenCalled();
  });

  it("a stream cut off before done is a retryable failure; retry resends the same text", async () => {
    streamTurn.mockImplementationOnce(emitting([{ type: "reply.delta", text: "Hol" }]));
    const { result } = setup();

    act(() => result.current.send("hola"));
    await waitFor(() => expect(result.current.failure).not.toBeNull());
    expect(result.current.failure).toMatchObject({ code: "connection_lost", text: "hola", retryable: true });
    expect(result.current.entries[0].status).toBe("failed");

    streamTurn.mockImplementation(emitting(COMPLETE_TURN));
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.requestPhase).toBe("idle"));
    await waitFor(() => expect(result.current.entries[0]?.status).toBe("complete"));

    expect(result.current.entries).toHaveLength(1);
    expect(streamTurn.mock.calls[1][0].text).toBe("hola");
  });

  it("a stream that went quiet keeps the words so far and offers retry, like a dropped connection", async () => {
    streamTurn.mockImplementationOnce(async ({ onEvent }) => {
      onEvent({ type: "reply.delta", text: "¡Hola! Bien" });
      throw new TurnRequestError(0, "connection_lost");
    });
    const { result } = setup();

    act(() => result.current.send("hola"));
    await waitFor(() => expect(result.current.requestPhase).toBe("idle"));

    expect(result.current.failure).toMatchObject({ code: "connection_lost", text: "hola", retryable: true });
    expect(result.current.failure?.entryKey).toBe(result.current.entries[0].key);
    expect(result.current.entries[0]).toMatchObject({ replyText: "¡Hola! Bien", status: "failed" });

    streamTurn.mockImplementation(emitting(COMPLETE_TURN));
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.entries[0]?.status).toBe("complete"));
    expect(result.current.entries).toHaveLength(1);
    expect(streamTurn.mock.calls[1][0].text).toBe("hola");
  });

  it("a mid-stream tutor error keeps the partial reply and offers retry", async () => {
    streamTurn.mockImplementation(
      emitting([
        { type: "reply.delta", text: "Hola" },
        { type: "error", code: "tutor_busy", retryable: true },
        { type: "done", status: "partial", remainingFraction: 0.8 },
      ]),
    );
    const { result } = setup();

    act(() => result.current.send("hola"));

    await waitFor(() => expect(result.current.failure?.code).toBe("tutor_busy"));
    expect(result.current.entries[0]).toMatchObject({ replyText: "Hola", status: "partial" });
  });

  /** Streams the first words, then holds the turn open until it is aborted. */
  function holdingOpen({ onEvent, signal }: StreamTurnOptions) {
    onEvent({ type: "reply.delta", text: "¡Hola! Bienvenido" });
    return new Promise<void>((_resolve, reject) => {
      signal?.addEventListener("abort", () => reject(new Error("aborted")));
    });
  }

  it("takes no more of a stopped turn's events, so speech stopped with it doesn't start again", async () => {
    let late: (() => void) | undefined;
    streamTurn.mockImplementationOnce(({ onEvent, signal }: StreamTurnOptions) => {
      onEvent({ type: "reply.delta", text: "¡Hola! Bien" });
      // A platform stream that hands over one more delta after the abort, as a read already finished would.
      late = () => onEvent({ type: "reply.delta", text: "venido. ¿Qué quieres?" });
      return new Promise<void>((_resolve, reject) => {
        signal?.addEventListener("abort", () => reject(new Error("aborted")));
      });
    });
    const { result, speak } = setup();

    act(() => result.current.send("hola"));
    await waitFor(() => expect(result.current.requestPhase).toBe("replying"));
    act(() => result.current.interrupt());
    act(() => late?.());

    await waitFor(() => expect(result.current.requestPhase).toBe("idle"));
    expect(speak.mock.calls).toEqual([["¡Hola!"]]);
    expect(result.current.entries[0]?.replyText).toBe("¡Hola! Bien");
  });

  it("an interrupted turn keeps the words so far, unspoken, and retry sends the same text", async () => {
    streamTurn.mockImplementationOnce(holdingOpen);
    const { result, speak } = setup();

    act(() => result.current.send("hola"));
    await waitFor(() => expect(result.current.requestPhase).toBe("replying"));
    act(() => result.current.interrupt());

    await waitFor(() => expect(result.current.requestPhase).toBe("idle"));
    expect(streamTurn.mock.calls[0][0].signal?.aborted).toBe(true);
    expect(result.current.failure).toMatchObject({ code: "connection_lost", text: "hola", retryable: true });
    expect(result.current.entries[0]).toMatchObject({ replyText: "¡Hola! Bienvenido", status: "failed" });
    // "¡Hola!" was a finished sentence; the rest was cut off, so it isn't read out.
    expect(speak.mock.calls).toEqual([["¡Hola!"]]);

    streamTurn.mockImplementation(emitting(COMPLETE_TURN));
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.entries[0]?.status).toBe("complete"));
    expect(result.current.entries).toHaveLength(1);
    expect(streamTurn.mock.calls[1][0].text).toBe("hola");
  });

  /**
   * Streams the whole reply, then holds the turn open for its corrections until `finish` or `drop`;
   * `keepAlive` is the server's keep-alive arriving meanwhile.
   */
  function replyThenHold() {
    let finish: () => void = () => {};
    let drop: (err?: Error) => void = () => {};
    let keepAlive: () => void = () => {};
    const stream = ({ onEvent, onData, signal }: StreamTurnOptions) => {
      keepAlive = () => onData?.();
      COMPLETE_TURN.slice(0, 4).forEach(onEvent);
      return new Promise<void>((resolve, reject) => {
        signal?.addEventListener("abort", () => reject(new Error("aborted")));
        finish = () => {
          COMPLETE_TURN.slice(4).forEach(onEvent);
          resolve();
        };
        drop = (err) => (err ? reject(err) : resolve());
      });
    };
    return { stream, finish: () => finish(), drop: (err?: Error) => drop(err), keepAlive: () => keepAlive() };
  }

  it("lets a turn whose whole reply has arrived finish when interrupted", async () => {
    const turn = replyThenHold();
    streamTurn.mockImplementationOnce(turn.stream);
    const { result } = setup();

    act(() => result.current.send("hola"));
    await waitFor(() => expect(result.current.entries[0]?.replyText).toBe("¡Hola! ¿Qué quieres?"));
    act(() => result.current.interrupt());
    expect(streamTurn.mock.calls[0][0].signal?.aborted).toBe(false);

    act(() => turn.finish());
    await waitFor(() => expect(result.current.requestPhase).toBe("idle"));
    expect(result.current.entries[0]).toMatchObject({ status: "complete", turnId: "t1", correctionsMissing: false, retryPrompt: "Try: Quiero un café." });
    expect(result.current.failure).toBeNull();
    expect(streamTurn).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["closes", undefined],
    ["breaks", new TurnRequestError(0, "network_error")],
  ])("keeps a whole reply when the stream %s before its corrections, with nothing to resend", async (_how, err) => {
    const turn = replyThenHold();
    streamTurn.mockImplementationOnce(turn.stream);
    const { result } = setup();

    act(() => result.current.send("hola"));
    await waitFor(() => expect(result.current.entries[0]?.replyText).toBe("¡Hola! ¿Qué quieres?"));
    act(() => turn.drop(err));

    await waitFor(() => expect(result.current.requestPhase).toBe("idle"));
    expect(result.current.entries).toHaveLength(1);
    expect(result.current.entries[0]).toMatchObject({ replyText: "¡Hola! ¿Qué quieres?", status: "complete", correctionsMissing: true });
    expect(result.current.failure).toBeNull();
  });

  it("marks the corrections missing on a turn the server finished without them", async () => {
    streamTurn.mockImplementationOnce(emitting([...COMPLETE_TURN.slice(0, 4), COMPLETE_TURN[5]]));
    const { result } = setup();

    act(() => result.current.send("hola"));
    await waitFor(() => expect(result.current.requestPhase).toBe("idle"));
    expect(result.current.entries[0]).toMatchObject({ replyText: "¡Hola! ¿Qué quieres?", status: "complete", correctionsMissing: true });
    expect(result.current.failure).toBeNull();
  });

  it("shows corrections that arrived before the stream dropped, without the missing-corrections note", async () => {
    streamTurn.mockImplementationOnce(emitting(COMPLETE_TURN.slice(0, 5)));
    const { result } = setup();

    act(() => result.current.send("hola"));
    await waitFor(() => expect(result.current.requestPhase).toBe("idle"));
    expect(result.current.entries[0]).toMatchObject({
      status: "complete",
      correctionsMissing: false,
      retryPrompt: "Try: Quiero un café.",
      translation: "Hi! What do you want?",
    });
    expect(result.current.scenarioState).toEqual({ goals_met: [0], complete: false });
    expect(result.current.failure).toBeNull();
  });

  it("gives up on the interrupted turn once its stream has been silent a while after resume: complete, its corrections marked missing", async () => {
    const turn = replyThenHold();
    streamTurn.mockImplementationOnce(turn.stream);
    const { result } = setup();

    act(() => result.current.send("hola"));
    await waitFor(() => expect(result.current.entries[0]?.replyText).toBe("¡Hola! ¿Qué quieres?"));
    act(() => result.current.interrupt());
    fakeSilenceClock();
    act(() => result.current.resume());
    wait(RESUMED_TURN_SILENCE_MS - 1);
    expect(streamTurn.mock.calls[0][0].signal?.aborted).toBe(false);
    wait(1);

    vi.useRealTimers();
    await waitFor(() => expect(result.current.requestPhase).toBe("idle"));
    expect(streamTurn.mock.calls[0][0].signal?.aborted).toBe(true);
    expect(result.current.entries[0]).toMatchObject({ status: "complete", correctionsMissing: true });
    expect(result.current.failure).toBeNull();
  });

  it("keeps waiting after resume while the stream keeps sending, counting from its last data, and shows the corrections that follow", async () => {
    const turn = replyThenHold();
    streamTurn.mockImplementationOnce(turn.stream);
    const { result } = setup();

    act(() => result.current.send("hola"));
    await waitFor(() => expect(result.current.entries[0]?.replyText).toBe("¡Hola! ¿Qué quieres?"));
    act(() => result.current.interrupt());
    fakeSilenceClock();
    act(() => result.current.resume());
    wait(RESUMED_TURN_SILENCE_MS - 1);
    act(() => turn.keepAlive());
    wait(RESUMED_TURN_SILENCE_MS - 1);
    expect(streamTurn.mock.calls[0][0].signal?.aborted).toBe(false);
    act(() => turn.finish());

    vi.useRealTimers();
    await waitFor(() => expect(result.current.requestPhase).toBe("idle"));
    expect(result.current.entries[0]).toMatchObject({ status: "complete", correctionsMissing: false, translation: "Hi! What do you want?" });
    expect(result.current.scenarioState).toEqual({ goals_met: [0], complete: false });
  });

  it("a silence after the stream's last data still ends the turn", async () => {
    const turn = replyThenHold();
    streamTurn.mockImplementationOnce(turn.stream);
    const { result } = setup();

    act(() => result.current.send("hola"));
    await waitFor(() => expect(result.current.entries[0]?.replyText).toBe("¡Hola! ¿Qué quieres?"));
    act(() => result.current.interrupt());
    fakeSilenceClock();
    act(() => result.current.resume());
    wait(RESUMED_TURN_SILENCE_MS - 1);
    act(() => turn.keepAlive());
    wait(RESUMED_TURN_SILENCE_MS);

    vi.useRealTimers();
    await waitFor(() => expect(result.current.requestPhase).toBe("idle"));
    expect(result.current.entries[0]).toMatchObject({ status: "complete", correctionsMissing: true });
  });

  it("doesn't count time away again: the silence starts over at the next resume", async () => {
    const turn = replyThenHold();
    streamTurn.mockImplementationOnce(turn.stream);
    const { result } = setup();

    act(() => result.current.send("hola"));
    await waitFor(() => expect(result.current.entries[0]?.replyText).toBe("¡Hola! ¿Qué quieres?"));
    act(() => result.current.interrupt());
    fakeSilenceClock();
    act(() => result.current.resume());
    wait(RESUMED_TURN_SILENCE_MS - 1);
    act(() => result.current.interrupt());
    wait(RESUMED_TURN_SILENCE_MS);
    expect(streamTurn.mock.calls[0][0].signal?.aborted).toBe(false);

    act(() => result.current.resume());
    wait(RESUMED_TURN_SILENCE_MS - 1);
    expect(streamTurn.mock.calls[0][0].signal?.aborted).toBe(false);
    wait(1);
    vi.useRealTimers();
    await waitFor(() => expect(result.current.requestPhase).toBe("idle"));
    expect(result.current.entries[0]).toMatchObject({ status: "complete", correctionsMissing: true });
  });

  it("leaves a turn sent after the interrupt alone", async () => {
    const first = replyThenHold();
    const second = replyThenHold();
    streamTurn.mockImplementationOnce(first.stream).mockImplementationOnce(second.stream);
    const { result } = setup();

    act(() => result.current.send("hola"));
    await waitFor(() => expect(result.current.entries[0]?.replyText).toBe("¡Hola! ¿Qué quieres?"));
    act(() => result.current.interrupt());
    act(() => first.finish());
    await waitFor(() => expect(result.current.requestPhase).toBe("idle"));
    act(() => result.current.send("un café"));
    await waitFor(() => expect(result.current.entries[1]?.replyText).toBe("¡Hola! ¿Qué quieres?"));
    fakeSilenceClock();
    act(() => result.current.resume());
    wait(RESUMED_TURN_SILENCE_MS);

    expect(streamTurn.mock.calls[1][0].signal?.aborted).toBe(false);
    act(() => second.finish());
    vi.useRealTimers();
    await waitFor(() => expect(result.current.requestPhase).toBe("idle"));
    expect(result.current.entries[1]).toMatchObject({ status: "complete", correctionsMissing: false });
  });

  it("doesn't stop waiting on a turn whose reply is still arriving", async () => {
    streamTurn.mockImplementationOnce(holdingOpen);
    const { result } = setup();

    act(() => result.current.send("hola"));
    await waitFor(() => expect(streamTurn).toHaveBeenCalledTimes(1));
    fakeSilenceClock();
    act(() => result.current.resume());
    wait(RESUMED_TURN_SILENCE_MS);

    expect(streamTurn.mock.calls[0][0].signal?.aborted).toBe(false);
    expect(result.current.requestPhase).not.toBe("idle");
  });

  it("an interrupted turn still waiting for its first words ends like a dropped connection", async () => {
    streamTurn.mockImplementationOnce(
      ({ signal }) => new Promise<void>((_resolve, reject) => signal?.addEventListener("abort", () => reject(new Error("aborted")))),
    );
    const { result } = setup();

    act(() => result.current.send("hola"));
    await waitFor(() => expect(streamTurn).toHaveBeenCalledTimes(1));
    act(() => result.current.interrupt());

    await waitFor(() => expect(result.current.requestPhase).toBe("idle"));
    expect(streamTurn.mock.calls[0][0].signal?.aborted).toBe(true);
    expect(result.current.failure).toMatchObject({ code: "connection_lost", text: "hola", retryable: true });
    expect(result.current.entries[0]).toMatchObject({ replyText: "", status: "failed" });

    streamTurn.mockImplementation(emitting(COMPLETE_TURN));
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.entries[0]?.status).toBe("complete"));
    expect(result.current.entries).toHaveLength(1);
  });

  it("interrupting with no turn in flight does nothing", () => {
    const { result } = setup();
    act(() => result.current.interrupt());
    expect(result.current.failure).toBeNull();
  });

  it("leaving aborts the turn in flight", async () => {
    streamTurn.mockImplementationOnce(holdingOpen);
    const { result, unmount } = setup();

    act(() => result.current.send("hola"));
    await waitFor(() => expect(result.current.requestPhase).toBe("replying"));
    unmount();

    expect(streamTurn.mock.calls[0][0].signal?.aborted).toBe(true);
  });

  it("ignores empty input", () => {
    const { result } = setup();
    act(() => result.current.send("   "));
    expect(result.current.entries).toHaveLength(0);
    expect(streamTurn).not.toHaveBeenCalled();
  });

  it("is busy from sending a turn until it ends", async () => {
    let finish: () => void = () => {};
    streamTurn.mockImplementation(() => new Promise<void>((resolve) => (finish = resolve)));
    const { result } = setup();
    expect(result.current.busy).toBe(false);

    act(() => result.current.send("hola"));
    expect(result.current.busy).toBe(true);
    await waitFor(() => expect(streamTurn).toHaveBeenCalled());
    await act(async () => finish());

    await waitFor(() => expect(result.current.busy).toBe(false));
  });

  it("replays a reply from the start, at the normal rate or slowly", () => {
    const { result, speakAll } = setup();
    act(() => result.current.replay("¡Hola! ¿Qué quieres?", false));
    act(() => result.current.replay("¡Hola! ¿Qué quieres?", true));
    expect(speakAll.mock.calls).toEqual([
      ["¡Hola! ¿Qué quieres?", NORMAL_RATE],
      ["¡Hola! ¿Qué quieres?", SLOW_RATE],
    ]);
  });
});
