import type { OutreachDraftKind } from "@myjobhunter/api-client/types/person/outreach-draft-kind";
import type { PersonStatus } from "@myjobhunter/api-client/types/person/person-status";
import type { OutreachNotice } from "./OutreachNotice";

/** What the drafting sheet shows and does: both messages being edited, and the writing, saving, copying and marking of them. */
export interface OutreachDraftControls {
  kind: OutreachDraftKind;
  setKind: (kind: OutreachDraftKind) => void;
  text: string;
  setText: (text: string) => void;
  /** The kind being written now, by this sheet or an earlier one for the same person. */
  writing: OutreachDraftKind | null;
  isSaving: boolean;
  isMarking: boolean;
  /** Writing, saving or marking: nothing else starts meanwhile. */
  isBusy: boolean;
  canWrite: boolean;
  isTooLong: boolean;
  /** Why Copy can't be pressed, or null. */
  copyBlock: "empty" | "tooLong" | null;
  profileUrl: string | null;
  /** The status to offer once the message is copied, or null. */
  sentStatus: PersonStatus | null;
  /** True when this sheet started the request being written: a sheet opened on one in progress reads nothing out. */
  isWaitAnnounced: boolean;
  notice: OutreachNotice | null;
  failure: string | null;
  write: () => void;
  copy: (openProfile: boolean) => Promise<void>;
  markSent: () => Promise<void>;
  /** Saves what was edited, then closes; stays open (with the reason) when it can't be saved. */
  close: () => Promise<void>;
}
