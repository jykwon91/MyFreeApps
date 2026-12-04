import type { CHAT_ROLE } from "../../data/ask/askChatWire";

export type ChatRole = (typeof CHAT_ROLE)[keyof typeof CHAT_ROLE];
