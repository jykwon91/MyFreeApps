import { MAX_DISHES_PER_VISIT, VISIT_NOTES_MAX_LENGTH } from "@myfoodlog/api-client/constants/limits";
import { characterCount } from "@platform/core/utils/characterCount";
import { FormField, LoadingButton, PinnedBar, ScrollWithPinnedBar, useDiscardPrompt, useLeaveWhenSaved, useTheme } from "@platform/mobile";
import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import SectionHeading from "../../components/SectionHeading";
import ReactionPicker from "../../components/ReactionPicker";
import { LOG_VISIT_COPY } from "../../constants/logVisit";
import { TEST_IDS } from "../../constants/testIds";
import { useSaveVisit } from "../../hooks/useSaveVisit";
import { useVisitDraft } from "../../hooks/useVisitDraft";
import { newClientId } from "../../utils/newClientId";
import { releaseHeldPhoto } from "../../utils/photoFiles";
import { isDraftStarted } from "../../utils/visitDraftReducer";
import DishList from "./DishList";
import DishQuickAdd from "./DishQuickAdd";
import PhotosStep from "./PhotosStep";
import PlaceStep from "./PlaceStep";
import WouldReturnPicker from "./WouldReturnPicker";

/**
 * Log a visit: the place, how it was, the dishes, photos, notes and whether to go back. Only the place is needed, so
 * three taps save it; the rest can be added now or never. Save puts the whole visit on the phone at once and it syncs
 * from there, so it works with no signal. Leaving with something entered asks first, and photos kept for a visit that
 * was never saved are deleted.
 */
export default function LogVisitScreen() {
  const { spacing, colors, fontSize } = useTheme();
  const [draft, dispatch] = useVisitDraft();
  // Made once per form, so a Save pressed twice (or retried after a failure) is one visit.
  const [visitClientId] = useState(newClientId);
  const [visitedAt] = useState(() => new Date().toISOString());
  const { isLeaving, leave } = useLeaveWhenSaved("/");
  const { isSaving, save } = useSaveVisit({ draft, visitClientId, visitedAt, onSaved: leave });
  useDiscardPrompt(isDraftStarted(draft) && !isLeaving, isSaving);

  // The photos the form holds when it closes without saving are the form's to delete; saved ones belong to the outbox.
  const heldPhotos = useRef(draft.photos);
  const isSaved = useRef(false);
  useEffect(() => {
    heldPhotos.current = draft.photos;
    isSaved.current = isLeaving;
  });
  useEffect(
    () => () => {
      if (!isSaved.current) for (const photo of heldPhotos.current) releaseHeldPhoto(photo.file_uri);
    },
    [],
  );

  const isBusy = isSaving || isLeaving;
  return (
    <ScrollWithPinnedBar
      bar={
        <PinnedBar bottomSpacing={spacing.md} style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.xs }}>
          {draft.place === null ? <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{LOG_VISIT_COPY.pickAPlace}</Text> : null}
          <LoadingButton disabled={draft.place === null} isLoading={isBusy} loadingText={LOG_VISIT_COPY.saving} onPress={save} testID={TEST_IDS.saveVisit}>
            {LOG_VISIT_COPY.save}
          </LoadingButton>
        </PinnedBar>
      }
      contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }}
      keyboardShouldPersistTaps="handled"
    >
      <View style={{ gap: spacing.md }}>
        <SectionHeading>{LOG_VISIT_COPY.placeHeading}</SectionHeading>
        <PlaceStep disabled={isBusy} onChange={(place) => dispatch(place === null ? { type: "place-cleared" } : { type: "place-chosen", place })} place={draft.place} />
      </View>
      <View style={{ gap: spacing.md }}>
        <SectionHeading>{LOG_VISIT_COPY.reactionHeading}</SectionHeading>
        <ReactionPicker label={LOG_VISIT_COPY.reactionHeading} onChange={(reaction) => dispatch({ type: "reaction-set", reaction })} testId={TEST_IDS.visitReaction} value={draft.reaction} />
      </View>
      <View style={{ gap: spacing.md }}>
        <SectionHeading>{LOG_VISIT_COPY.dishesHeading}</SectionHeading>
        <DishList disabled={isBusy} dishes={draft.dishes} onRemove={(clientId) => dispatch({ type: "dish-removed", clientId })} />
        <DishQuickAdd isFull={draft.dishes.length >= MAX_DISHES_PER_VISIT} onAdd={(dish) => dispatch({ type: "dish-added", dish })} />
      </View>
      <View style={{ gap: spacing.md }}>
        <SectionHeading>{LOG_VISIT_COPY.photosHeading}</SectionHeading>
        <PhotosStep disabled={isBusy} onAdded={(photo) => dispatch({ type: "photo-added", photo })} onRemoved={(clientId) => dispatch({ type: "photo-removed", clientId })} photos={draft.photos} />
      </View>
      <View style={{ gap: spacing.md }}>
        <SectionHeading>{LOG_VISIT_COPY.notesHeading}</SectionHeading>
        <FormField
          counter={characterCount(draft.notes, VISIT_NOTES_MAX_LENGTH)}
          label={LOG_VISIT_COPY.notesLabel}
          maxLength={VISIT_NOTES_MAX_LENGTH}
          multiline
          onChangeText={(notes) => dispatch({ type: "notes-set", notes })}
          placeholder={LOG_VISIT_COPY.notesPlaceholder}
          testID={TEST_IDS.notes}
          value={draft.notes}
        />
      </View>
      <View style={{ gap: spacing.md }}>
        <SectionHeading>{LOG_VISIT_COPY.wouldReturnHeading}</SectionHeading>
        <WouldReturnPicker onChange={(wouldReturn) => dispatch({ type: "would-return-set", wouldReturn })} value={draft.wouldReturn} />
      </View>
    </ScrollWithPinnedBar>
  );
}
