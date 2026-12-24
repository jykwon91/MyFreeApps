import { OUTREACH_DRAFT_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/outreachDraftMessages";
import type { OutreachDraftKind } from "@myjobhunter/api-client/types/person/outreach-draft-kind";

/** The two messages, in the order the website's tabs have them. */
export const OUTREACH_DRAFT_KIND_SEGMENTS: readonly { value: OutreachDraftKind; label: string }[] = [
  { value: "connection_note", label: MESSAGES.noteTab },
  { value: "follow_up", label: MESSAGES.followUpTab },
];

/** The messages, in the same order. */
export const OUTREACH_DRAFT_KINDS: readonly OutreachDraftKind[] = OUTREACH_DRAFT_KIND_SEGMENTS.map((segment) => segment.value);
