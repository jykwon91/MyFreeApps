import type { OutreachDraftKind } from "@myjobhunter/api-client/types/person/outreach-draft-kind";

export interface OutreachDraftPanelProps {
  kind: OutreachDraftKind;
  text: string;
  isTooLong: boolean;
  isWriting: boolean;
  /** A message is being written, so another can't be asked for yet. */
  isBusy: boolean;
  isSaving: boolean;
  profileUrl: string | null;
  onChange: (text: string) => void;
  onBlur: () => void;
  onWrite: () => void;
  onCopy: (openProfile: boolean) => void;
}
