import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { AxiosError, AxiosHeaders, type AxiosResponse } from "axios";
import { ASK_CARD } from "@mygamingassistant/api-client/wow/data/ask/askCardKinds";
import { ASK_FAILURE } from "@mygamingassistant/api-client/wow/data/ask/askFailureKinds";
import { ASK_ERROR_DETAIL } from "@mygamingassistant/api-client/wow/data/ask/askErrorDetails";
import { ASK_LIMITS } from "@mygamingassistant/api-client/wow/data/ask/askLimits";
import { ASK_PHASE } from "@mygamingassistant/api-client/wow/data/ask/askPhases";
import { ASK_TOOL } from "@mygamingassistant/api-client/wow/data/ask/askTools";
import { useAskChat } from "@mygamingassistant/api-client/wow/hooks/ask/useAskChat";
import type { AskTurnstileState } from "@mygamingassistant/api-client/wow/types/ask/askTurnstileState";
import type { ChatTurnResponse } from "@mygamingassistant/api-client/wow/types/ask/chatTurnResponse";
import { askToolData } from "./wowAskWorld";

const sendChatTurn = vi.hoisted(() => vi.fn());
vi.mock("@mygamingassistant/api-client/wow/api/wowChatApi", () => ({ sendChatTurn }));

const TOKEN = "turnstile-fixture-token";
const TICKET = "fixture-ticket";

const turnstile: AskTurnstileState = {
  widget: {
    needsToken: true,
    token: TOKEN,
    resetKey: 0,
    expired: false,
    onVerify: () => undefined,
    onExpire: () => undefined,
    reset: () => undefined,
  },
  takeToken: async () => TOKEN,
};

function toolUse(): ChatTurnResponse {
  return {
    message: {
      role: "assistant",
      content: [{ type: "tool_use", id: "toolu_fixture", name: ASK_TOOL.searchNpcs, input: { query: "warlock trainer", from_zone: "Desolace" } }],
    },
    stop_reason: "tool_use",
    ticket: TICKET,
    rounds_left: 3,
  };
}

function text(t: string): ChatTurnResponse {
  return { message: { role: "assistant", content: [{ type: "text", text: t }] }, stop_reason: "end_turn", ticket: TICKET, rounds_left: 2 };
}

function failedWith(status: number, detail: string, retryAfter?: string): AxiosError {
  const headers = new AxiosHeaders(retryAfter ? { "retry-after": retryAfter } : {});
  const response = { status, data: { detail }, headers, statusText: "", config: { headers } } as AxiosResponse;
  return new AxiosError(String(status), "ERR_BAD_REQUEST", undefined, undefined, response);
}

function rateLimited(): AxiosError {
  return failedWith(429, "Too many requests", "42");
}

const data = askToolData();

beforeEach(() => {
  sendChatTurn.mockReset();
  window.sessionStorage.clear();
});
afterEach(() => window.sessionStorage.clear());

describe("useAskChat", () => {
  it("asks, runs the tool, shows its card and the answer", async () => {
    sendChatTurn.mockResolvedValueOnce(toolUse()).mockResolvedValueOnce(text("Your nearest trainers are in the Eastern Kingdoms."));
    const { result } = renderHook(() => useAskChat(data, turnstile));

    act(() => result.current.ask("where's the closest warlock trainer if i'm in desolace"));
    expect(result.current.phase).not.toBe(ASK_PHASE.idle);
    await waitFor(() => expect(result.current.phase).toBe(ASK_PHASE.idle));

    expect(sendChatTurn).toHaveBeenCalledTimes(2);
    expect(sendChatTurn.mock.calls[0][1]).toBe(TOKEN);
    expect(sendChatTurn.mock.calls[1][1]).toBe("");
    expect(sendChatTurn.mock.calls[1][0].ticket).toBe(TICKET);
    const [turn] = result.current.turns;
    expect(turn.answer).toBe("Your nearest trainers are in the Eastern Kingdoms.");
    expect(turn.cards[0].card.kind).toBe(ASK_CARD.npcs);
    expect(result.current.failure).toBeNull();
    expect(window.sessionStorage.length).toBe(1);
  });

  it("a follow-up question carries the last answer's ticket, also after a reload", async () => {
    sendChatTurn.mockResolvedValueOnce(text("First answer.")).mockResolvedValueOnce(text("Second answer."));
    const first = renderHook(() => useAskChat(data, turnstile));
    act(() => first.result.current.ask("where is booty bay"));
    await waitFor(() => expect(first.result.current.turns[0]?.answer).toBe("First answer."));
    expect(sendChatTurn.mock.calls[0][0].ticket).toBeUndefined();
    first.unmount();

    // A new page load reads the chat (and its ticket) back from sessionStorage.
    const { result } = renderHook(() => useAskChat(data, turnstile));
    act(() => result.current.ask("and the nearest flight master?"));
    await waitFor(() => expect(result.current.turns[1]?.answer).toBe("Second answer."));
    expect(sendChatTurn.mock.calls[1][0].ticket).toBe(TICKET);
    expect(sendChatTurn.mock.calls[1][1]).toBe(TOKEN);
  });

  it("a failure rolls the chat back and Retry asks the same question", async () => {
    sendChatTurn.mockRejectedValueOnce(failedWith(500, "chat_failed"));
    const { result } = renderHook(() => useAskChat(data, turnstile));
    act(() => result.current.ask("where is booty bay"));
    await waitFor(() => expect(result.current.failure).not.toBeNull());
    expect(result.current.failure).toMatchObject({ kind: ASK_FAILURE.failed, retryAfterSeconds: null });
    expect(result.current.turns).toEqual([]);
    expect(result.current.failedQuestion).toBe("where is booty bay");

    sendChatTurn.mockResolvedValueOnce(text("It's on the south tip of Stranglethorn."));
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.turns[0]?.answer).toBe("It's on the south tip of Stranglethorn."));
    expect(result.current.failure).toBeNull();
  });

  it("Cancel puts the question back in the box and keeps the chat as it was", async () => {
    sendChatTurn.mockImplementationOnce(
      (_body: unknown, _token: string, signal: AbortSignal) =>
        new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(new Error("aborted")))),
    );
    const { result } = renderHook(() => useAskChat(data, turnstile));
    act(() => result.current.ask("slow question"));
    await waitFor(() => expect(result.current.phase).toBe(ASK_PHASE.thinking));
    act(() => result.current.cancel());
    await waitFor(() => expect(result.current.phase).toBe(ASK_PHASE.idle));
    expect(result.current.draft).toBe("slow question");
    expect(result.current.turns).toEqual([]);
    expect(result.current.failure).toBeNull();
  });

  it("New chat clears, and Undo brings it back", async () => {
    sendChatTurn.mockResolvedValueOnce(text("Hi."));
    const { result } = renderHook(() => useAskChat(data, turnstile));
    act(() => result.current.ask("hello"));
    await waitFor(() => expect(result.current.turns[0]?.answer).toBe("Hi."));
    act(() => result.current.newChat());
    expect(result.current.turns).toEqual([]);
    expect(result.current.canUndo).toBe(true);
    act(() => result.current.undoNewChat());
    expect(result.current.turns).toHaveLength(1);
  });

  it("ignores empty questions and a second question while one is being answered", async () => {
    sendChatTurn.mockResolvedValueOnce(text("One."));
    const { result } = renderHook(() => useAskChat(data, turnstile));
    act(() => result.current.ask("   "));
    expect(sendChatTurn).not.toHaveBeenCalled();
    act(() => {
      result.current.ask("first");
      result.current.ask("second");
    });
    await waitFor(() => expect(result.current.phase).toBe(ASK_PHASE.idle));
    expect(result.current.turns.map((t) => t.question)).toEqual(["first"]);
  });

  it("shows the question at once, before the human check has passed", async () => {
    let pass: (token: string) => void = () => undefined;
    const waiting: AskTurnstileState = { ...turnstile, takeToken: () => new Promise<string>((resolve) => (pass = resolve)) };
    sendChatTurn.mockResolvedValueOnce(text("Checked."));
    const { result } = renderHook(() => useAskChat(data, waiting));
    act(() => result.current.ask("where is booty bay"));
    expect(result.current.phase).toBe(ASK_PHASE.checking);
    expect(result.current.turns.map((t) => t.question)).toEqual(["where is booty bay"]);
    expect(result.current.turns[0].pending).toBe(true);
    await act(async () => pass(TOKEN));
    await waitFor(() => expect(result.current.turns[0]?.answer).toBe("Checked."));
    expect(sendChatTurn).toHaveBeenCalledTimes(1);
  });

  describe("a wait the server asked for", () => {
    beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
    afterEach(() => vi.useRealTimers());

    it("holds back every question, not just Retry, until the Retry-After is over", async () => {
      sendChatTurn.mockRejectedValueOnce(rateLimited()).mockResolvedValueOnce(text("Back."));
      const { result } = renderHook(() => useAskChat(data, turnstile));
      act(() => result.current.ask("where is booty bay"));
      await waitFor(() => expect(result.current.failure).toMatchObject({ kind: ASK_FAILURE.rateLimited }));
      expect(result.current.blocked).toBe(true);

      act(() => result.current.ask("something else"));
      act(() => result.current.retry());
      expect(sendChatTurn).toHaveBeenCalledTimes(1);

      await act(async () => vi.advanceTimersByTimeAsync(41_000));
      expect(result.current.blocked).toBe(true);
      await act(async () => vi.advanceTimersByTimeAsync(1_500));
      expect(result.current.blocked).toBe(false);

      act(() => result.current.retry());
      await waitFor(() => expect(result.current.turns[0]?.answer).toBe("Back."));
      expect(result.current.blocked).toBe(false);
    });

    it("holds questions back after the daily limit, which has no Retry-After, for an hour", async () => {
      sendChatTurn.mockRejectedValueOnce(failedWith(429, ASK_ERROR_DETAIL.dailyLimit)).mockResolvedValueOnce(text("Tomorrow."));
      const { result } = renderHook(() => useAskChat(data, turnstile));
      act(() => result.current.ask("where is booty bay"));
      await waitFor(() => expect(result.current.failure).toMatchObject({ kind: ASK_FAILURE.dailyLimit }));
      expect(result.current.blocked).toBe(true);
      act(() => result.current.ask("one more"));
      expect(sendChatTurn).toHaveBeenCalledTimes(1);
      await act(async () => vi.advanceTimersByTimeAsync(ASK_LIMITS.dailyCapFallbackMs + 1_000));
      expect(result.current.blocked).toBe(false);
    });

    it("does not hold anything back after a failure that asked for no wait", async () => {
      sendChatTurn.mockRejectedValueOnce(failedWith(500, "chat_failed"));
      const { result } = renderHook(() => useAskChat(data, turnstile));
      act(() => result.current.ask("where is booty bay"));
      await waitFor(() => expect(result.current.failure).not.toBeNull());
      expect(result.current.blocked).toBe(false);
    });
  });
});
