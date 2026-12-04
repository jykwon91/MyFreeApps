import type { ChatToolUseBlock } from "./chatToolUseBlock";
import type { ChatTurnRequest } from "./chatTurnRequest";
import type { ChatTurnResponse } from "./chatTurnResponse";
import type { AskToolOutcome } from "./askToolOutcome";

/** The turn loop's outside world — the relay call and the tool runner — so tests can play both. */
export interface AskTurnDeps {
  /** `isNewMessage` = the call that carries the human check. */
  send: (body: ChatTurnRequest, isNewMessage: boolean) => Promise<ChatTurnResponse>;
  runTool: (call: ChatToolUseBlock) => Promise<AskToolOutcome>;
}
