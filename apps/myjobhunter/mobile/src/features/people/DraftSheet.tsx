import { OUTREACH_DRAFT_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/outreachDraftMessages";
import { personDisplayName } from "@myjobhunter/api-client/utils/personDisplayName";
import { FormSheet, FormSheetCancelButton, SegmentedControl, useAnnouncement, useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { OUTREACH_DRAFT_KIND_SEGMENTS } from "../../constants/outreachDraftKinds";
import type { DraftSheetProps } from "../../types/DraftSheetProps";
import DraftEditor from "./DraftEditor";
import DraftSentPrompt from "./DraftSentPrompt";
import { useOutreachDraft } from "./useOutreachDraft";

/**
 * Writes, edits and copies a LinkedIn message to one person. The app sends nothing and never calls LinkedIn: it
 * opens their profile in the browser for the user to paste into. Results show in the sheet, where a toast would sit behind it.
 */
export default function DraftSheet(props: DraftSheetProps) {
  const { colors, fontSize } = useTheme();
  const controls = useOutreachDraft(props);
  useAnnouncement(controls.notice?.text, "polite", { repeatKey: controls.notice?.id });

  return (
    <FormSheet failure={controls.failure} isBusy={controls.isSaving || controls.isMarking} isOpen onRequestClose={() => void controls.close()} title={MESSAGES.title(personDisplayName(props.person))}>
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{MESSAGES.hint}</Text>
      <SegmentedControl accessibilityLabel={MESSAGES.tabsLabel} disabled={controls.isBusy} onChange={controls.setKind} segments={OUTREACH_DRAFT_KIND_SEGMENTS} value={controls.kind} />
      <DraftEditor controls={controls} />
      <DraftSentPrompt controls={controls} />
      <FormSheetCancelButton>{MESSAGES.close}</FormSheetCancelButton>
    </FormSheet>
  );
}
