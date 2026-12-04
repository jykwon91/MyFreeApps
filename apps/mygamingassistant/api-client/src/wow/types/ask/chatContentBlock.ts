import type { ChatTextBlock } from "./chatTextBlock";
import type { ChatToolResultBlock } from "./chatToolResultBlock";
import type { ChatToolUseBlock } from "./chatToolUseBlock";

/** The only block kinds the chat relay accepts or returns. */
export type ChatContentBlock = ChatTextBlock | ChatToolUseBlock | ChatToolResultBlock;
