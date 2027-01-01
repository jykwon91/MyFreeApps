import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";

/** What the fake Ask relay hands back: one scripted answer per call to `POST /wow/chat/turn`. */
interface ScriptedReply {
  status: number;
  data: unknown;
  headers?: Record<string, string>;
}

export function textReply(text: string, ticket = "ticket-1"): ScriptedReply {
  return { status: 200, data: { message: { role: "assistant", content: [{ type: "text", text }] }, stop_reason: "end_turn", ticket, rounds_left: 3 } };
}

/** Claude asks the phone to run one tool, as the relay forwards it. */
export function toolReply(name: string, input: Record<string, unknown>, id = "toolu_01"): ScriptedReply {
  return {
    status: 200,
    data: { message: { role: "assistant", content: [{ type: "tool_use", id, name, input }] }, stop_reason: "tool_use", ticket: "ticket-0", rounds_left: 3 },
  };
}

export function failureReply(status: number, detail: string): ScriptedReply {
  return { status, data: { detail } };
}

/** A relay that answers each call with the next scripted reply (the last one repeats), and keeps the bodies it was sent. */
export function scriptedRelay(...replies: ScriptedReply[]): { route: FakeRoute; bodies: Record<string, unknown>[] } {
  const bodies: Record<string, unknown>[] = [];
  const route: FakeRoute = (body) => {
    bodies.push(body);
    return replies[Math.min(bodies.length - 1, replies.length - 1)];
  };
  return { route, bodies };
}
