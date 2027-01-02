import { useGetPlaceQuery, useUpdatePlaceMutation } from "@myfoodlog/api-client/store/placesApi";
import { SwitchRow, useToast } from "@platform/mobile";
import { NUDGE_COPY } from "../../constants/nudge";

/**
 * Whether a restaurant gets the finish-this-visit reminder: on until the owner says never for this place. Saved at once
 * (the place's own setting, so it holds on every phone), and says so.
 */
export default function NeverNudgeRow({ placeId }: { placeId: string }) {
  const place = useGetPlaceQuery(placeId);
  const [update, { isLoading }] = useUpdatePlaceMutation();
  const { showToast } = useToast();
  if (place.data === undefined) return null;
  const never = place.data.never_nudge;

  async function change(wantsReminders: boolean): Promise<void> {
    try {
      await update({ placeId, changes: { never_nudge: !wantsReminders } }).unwrap();
      showToast(NUDGE_COPY.neverForPlaceSaved, "success");
    } catch {
      showToast(NUDGE_COPY.neverForPlaceFailed, "error");
    }
  }

  return <SwitchRow disabled={isLoading} label={NUDGE_COPY.neverForPlace} note={NUDGE_COPY.neverForPlaceNote} onValueChange={(next) => void change(next)} value={!never} />;
}
