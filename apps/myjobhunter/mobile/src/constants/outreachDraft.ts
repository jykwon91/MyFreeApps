import { OUTREACH_DRAFT_MESSAGES } from "@myjobhunter/api-client/constants/outreachDraftMessages";
import type { DiscardCopy } from "@platform/core/types/discard/discard-copy";

/** What only the phone's drafting sheet says; the rest is the shared OUTREACH_DRAFT_MESSAGES. */
export const PHONE_DRAFT_MESSAGES = {
  openHint: "Opens a sheet to write a message to them",
  waitHeading: "Writing your draft…",
  // The server saves the draft whether or not this sheet is still open, so there is nothing to cancel.
  waitBody: "This can take up to half a minute. You can close this sheet: the draft is saved on this person when it's ready.",
  writeFirst: "Write a draft or type a message first",
  writeHint: "Writes a new draft of this message",
  copyHint: "Puts the message on the clipboard",
  copyAndOpenHint: "Puts the message on the clipboard, then opens their LinkedIn profile",
  couldntDraft: "I couldn't write a draft. Want to try again?",
  couldntSave: "I couldn't save your edit. Want to try again?",
  markedOtherNotSaved: "Status saved. The other message is over its limit and wasn't saved.",
  sentHint: "Moves them forward in your outreach and sets a follow-up date",
} as const;

/** Asked before a new draft throws away an edit that was never saved. */
export const REPLACE_EDIT_COPY: DiscardCopy = {
  discardTitle: "Replace your edit?",
  discardBody: "A new draft replaces the changes you made to this message.",
  keepEditing: "Keep my edit",
  discard: "Write a new draft",
};

/** Why Copy is off, by what is wrong with the message. */
export const COPY_BLOCK_HINTS = {
  empty: PHONE_DRAFT_MESSAGES.writeFirst,
  tooLong: OUTREACH_DRAFT_MESSAGES.noteTooLong,
} as const;

/** How tall the message box grows before it scrolls: its lines at the body text's line height. */
export const DRAFT_LINE_HEIGHT_RATIO = 1.5;
export const NOTE_VISIBLE_LINES = 8;
export const FOLLOW_UP_VISIBLE_LINES = 12;
/** The most of the window the message box takes at any text size (at large ones it is what stops it), so the caret and the buttons under it stay above the keyboard. On a short phone that is fewer lines than the box's own cap, on purpose. */
export const DRAFT_MAX_SCREEN_SHARE = 0.3;
