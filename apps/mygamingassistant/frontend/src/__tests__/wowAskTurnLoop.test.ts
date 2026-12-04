import { describe, expect, it, vi } from "vitest";
import { ASK_CARD } from "@mygamingassistant/api-client/wow/data/ask/askCardKinds";
import { ASK_COPY } from "@mygamingassistant/api-client/wow/data/ask/askCopy";
import { ASK_TOOL } from "@mygamingassistant/api-client/wow/data/ask/askTools";
import { runAskTurn } from "@mygamingassistant/api-client/wow/lib/ask/askTurnLoop";
import type { AskToolOutcome } from "@mygamingassistant/api-client/wow/types/ask/askToolOutcome";
import type { AskTurnDeps } from "@mygamingassistant/api-client/wow/types/ask/askTurnDeps";
import type { AskTurnEvents } from "@mygamingassistant/api-client/wow/types/ask/askTurnEvents";
import type { ChatMessage } from "@mygamingassistant/api-client/wow/types/ask/chatMessage";
import type { ChatTurnRequest } from "@mygamingassistant/api-client/wow/types/ask/chatTurnRequest";
import type { ChatTurnResponse } from "@mygamingassistant/api-client/wow/types/ask/chatTurnResponse";

const TICKET_1 = "fixture-ticket-1";
const TICKET_2 = "fixture-ticket-2";

function toolUseReply(id: string, roundsLeft: number, ticket: string): ChatTurnResponse {
  return {
    message: {
      role: "assistant",
      content: [
        { type: "text", text: "Let me look." },
        { type: "tool_use", id, name: ASK_TOOL.searchNpcs, input: { query: "warlock trainer" } },
      ],
    },
    stop_reason: "tool_use",
    ticket,
    rounds_left: roundsLeft,
  };
}

function textReply(text: string, ticket = TICKET_2): ChatTurnResponse {
  return { message: { role: "assistant", content: [{ type: "text", text }] }, stop_reason: "end_turn", ticket, rounds_left: 2 };
}

function last<T>(list: readonly T[]): T {
  return list[list.length - 1];
}

const OUTCOME: AskToolOutcome = {
  content: '{"results":[]}',
  isError: false,
  card: { kind: ASK_CARD.noResults, tool: ASK_TOOL.searchNpcs, query: "warlock trainer" },
};

function events(): AskTurnEvents & { log: string[] } {
  const log: string[] = [];
  return {
    log,
    onMessages: (m) => log.push(`messages:${m.length}`),
    onCard: (id) => log.push(`card:${id}`),
    onToolCalls: (calls) => log.push(`tools:${calls.map((c) => c.id).join(",")}`),
  };
}

describe("runAskTurn", () => {
  it("sends the question with the human check, runs the tool, sends the result with the ticket", async () => {
    const bodies: [ChatTurnRequest, boolean][] = [];
    const replies = [toolUseReply("toolu_a", 3, TICKET_1), textReply("Here they are.")];
    const deps: AskTurnDeps = {
      send: async (body, isNew) => {
        bodies.push([structuredClone(body), isNew]);
        return replies.shift()!;
      },
      runTool: vi.fn(async () => OUTCOME),
    };
    const ev = events();
    const { messages, ticket } = await runAskTurn([], null, "where's the closest warlock trainer?", deps, ev);

    expect(bodies[0][1]).toBe(true);
    expect(bodies[0][0]).toEqual({ messages: [{ role: "user", content: [{ type: "text", text: "where's the closest warlock trainer?" }] }] });
    expect(bodies[1][1]).toBe(false);
    expect(bodies[1][0].ticket).toBe(TICKET_1);
    expect(last(bodies[1][0].messages)).toEqual({
      role: "user",
      content: [{ type: "tool_result", tool_use_id: "toolu_a", content: OUTCOME.content, is_error: false }],
    });
    expect(messages).toHaveLength(4);
    expect(messages[3]).toEqual(textReply("Here they are.").message);
    expect(ticket).toBe(TICKET_2);
    expect(ev.log).toEqual(["messages:1", "messages:2", "tools:toolu_a", "card:toolu_a", "messages:3", "messages:4"]);
  });

  it("a follow-up question sends the previous answer's ticket with the human check", async () => {
    const bodies: [ChatTurnRequest, boolean][] = [];
    const deps: AskTurnDeps = {
      send: async (body, isNew) => {
        bodies.push([structuredClone(body), isNew]);
        return textReply("Hello.");
      },
      runTool: vi.fn(),
    };
    const history: ChatMessage[] = [
      { role: "user", content: [{ type: "text", text: "hi" }] },
      { role: "assistant", content: [{ type: "text", text: "Hi!" }] },
    ];
    const { messages, ticket } = await runAskTurn(history, TICKET_1, "and again", deps, events());
    expect(messages).toHaveLength(4);
    expect(deps.runTool).not.toHaveBeenCalled();
    expect(bodies).toHaveLength(1);
    expect(bodies[0][1]).toBe(true);
    expect(bodies[0][0].ticket).toBe(TICKET_1);
    expect(ticket).toBe(TICKET_2);
  });

  it("stops when no rounds are left and drops the unrun tool call", async () => {
    const deps: AskTurnDeps = { send: async () => toolUseReply("toolu_b", 0, TICKET_1), runTool: vi.fn() };
    const { messages, ticket } = await runAskTurn([], null, "q", deps, events());
    expect(deps.runTool).not.toHaveBeenCalled();
    expect(last(messages)).toEqual({ role: "assistant", content: [{ type: "text", text: "Let me look." }] });
    // The kept reply differs from the one the ticket signed, so there is no ticket to continue with.
    expect(ticket).toBeNull();
  });

  it("an empty final reply gets the 'couldn't finish' line", async () => {
    const empty: ChatTurnResponse = {
      message: { role: "assistant", content: [{ type: "tool_use", id: "toolu_c", name: ASK_TOOL.findPlaces, input: { query: "x" } }] },
      stop_reason: "max_tokens",
      ticket: TICKET_1,
      rounds_left: 2,
    };
    const { messages } = await runAskTurn([], null, "q", { send: async () => empty, runTool: vi.fn() }, events());
    expect(last(messages)).toEqual({ role: "assistant", content: [{ type: "text", text: ASK_COPY.unfinished }] });
  });

  it("runs several calls of one reply together and answers each by id", async () => {
    const two: ChatTurnResponse = {
      message: {
        role: "assistant",
        content: [
          { type: "tool_use", id: "toolu_1", name: ASK_TOOL.findPlaces, input: { query: "Booty Bay" } },
          { type: "tool_use", id: "toolu_2", name: ASK_TOOL.dungeonInfo, input: { query: "Deadmines" } },
        ],
      },
      stop_reason: "tool_use",
      ticket: TICKET_1,
      rounds_left: 2,
    };
    const replies = [two, textReply("Done.")];
    let lastBody: ChatTurnRequest | null = null;
    const deps: AskTurnDeps = {
      send: async (body) => {
        lastBody = body;
        return replies.shift()!;
      },
      runTool: async (c) => ({ content: c.id, isError: false, card: null }),
    };
    await runAskTurn([], null, "q", deps, events());
    expect(lastBody!.messages[lastBody!.messages.length - 1].content.map((b) => (b.type === "tool_result" ? b.tool_use_id : ""))).toEqual(["toolu_1", "toolu_2"]);
  });

  it("throws relay errors to the caller", async () => {
    const deps: AskTurnDeps = { send: async () => Promise.reject(new Error("429")), runTool: vi.fn() };
    await expect(runAskTurn([], null, "q", deps, events())).rejects.toThrow("429");
  });
});
