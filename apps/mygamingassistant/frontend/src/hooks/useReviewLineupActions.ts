import { showError, showSuccess, extractErrorMessage } from "@platform/ui";
import {
  useAcceptLineupMutation,
  useHideLineupMutation,
  useReclassifyLineupMutation,
} from "@mygamingassistant/api-client/store/lineupsApi";
import type { Lineup } from "@mygamingassistant/api-client/types/game";
import { fieldsToAcceptBody, initFieldsFromLineup } from "@/lib/review/classificationFields";
import type { ClassificationFields } from "@/types/review/classificationFields";

interface Callbacks {
  /** Called with the classifier's new suggestions after a successful Re-classify. */
  onReclassified: (fields: ClassificationFields) => void;
  /** Called after the lineup was hidden. */
  onHidden: () => void;
}

/** Accept / Hide / Re-classify mutations of one review card, with their toasts. */
export function useReviewLineupActions(lineup: Lineup, { onReclassified, onHidden }: Callbacks) {
  const [acceptLineup, { isLoading: isAccepting }] = useAcceptLineupMutation();
  const [hideLineup, { isLoading: isHiding }] = useHideLineupMutation();
  const [reclassify, { isLoading: isReclassifying }] = useReclassifyLineupMutation();

  const handleAccept = async (fields: ClassificationFields) => {
    const body = fieldsToAcceptBody(fields);
    try {
      await acceptLineup({ id: lineup.id, body }).unwrap();
      showSuccess("Lineup accepted.");
    } catch (err: unknown) {
      showError(extractErrorMessage(err));
    }
  };

  const handleHide = async () => {
    try {
      await hideLineup(lineup.id).unwrap();
      showSuccess("Lineup hidden.");
      onHidden();
    } catch {
      showError("Failed to hide lineup.");
    }
  };

  const handleReclassify = async () => {
    try {
      const result = await reclassify(lineup.id).unwrap();
      if (result.success) {
        onReclassified(
          initFieldsFromLineup({
            ...lineup,
            suggested_game_id: result.suggested_game_id,
            suggested_map_id: result.suggested_map_id,
            suggested_target_zone_id: result.suggested_target_zone_id,
            suggested_stand_zone_id: result.suggested_stand_zone_id,
            suggested_side: result.suggested_side,
            suggested_utility_type_id: result.suggested_utility_type_id,
            aim_anchor_x: result.aim_anchor_x,
            aim_anchor_y: result.aim_anchor_y,
            classification_confidence: result.confidence,
            classification_reasoning: result.reasoning,
          }),
        );
        showSuccess("Re-classified.");
      } else {
        showError(
          `Classification failed: ${result.error_codes.join(", ") || "unknown error"}`,
        );
      }
    } catch {
      showError("Re-classify request failed.");
    }
  };

  return { handleAccept, handleHide, handleReclassify, isAccepting, isHiding, isReclassifying };
}
