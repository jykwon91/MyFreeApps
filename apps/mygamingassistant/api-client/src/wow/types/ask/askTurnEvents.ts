import type { AskCard } from "./askCard";
import type { ChatMessage } from "./chatMessage";
import type { ChatToolUseBlock } from "./chatToolUseBlock";

/** What the turn loop reports while it runs, so the page can show the conversation and step lines as they grow. */
export interface AskTurnEvents {
  onMessages: (messages: ChatMessage[]) => void;
  onCard: (toolUseId: string, card: AskCard) => void;
  onToolCalls: (calls: readonly ChatToolUseBlock[]) => void;
}
