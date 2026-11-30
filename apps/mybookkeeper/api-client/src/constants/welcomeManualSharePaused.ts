/**
 * What the host sees, on web and phone, once too many wrong codes paused a
 * guide's share link (`share_paused`). Only a new link opens the guide again:
 * "Make a new link" stops sharing and shares again, which gives a new link and code.
 */
export const WELCOME_MANUAL_SHARE_PAUSED_MESSAGES = {
  banner: "Paused after too many wrong codes. Make a new link to share it again.",
  makeNewLink: "Make a new link",
  making: "Making a new link…",
  made: "New link made. Send your guests the new link and code.",
  failed: "I couldn't make a new link. Want to try again?",
} as const;
