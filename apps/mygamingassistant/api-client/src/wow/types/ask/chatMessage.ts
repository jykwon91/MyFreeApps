import type { ChatContentBlock } from "./chatContentBlock";
import type { ChatRole } from "./chatRole";

/** One message of the conversation, as the relay sends and receives it. */
export interface ChatMessage {
  role: ChatRole;
  content: ChatContentBlock[];
}
