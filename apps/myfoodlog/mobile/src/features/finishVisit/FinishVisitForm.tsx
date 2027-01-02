import { MAX_DISHES_PER_VISIT, VISIT_NOTES_MAX_LENGTH } from "@myfoodlog/api-client/constants/limits";
import type { VisitWithDetails } from "@myfoodlog/api-client/types/visit/visit-with-details";
import { characterCount } from "@platform/core/utils/characterCount";
import { FormField, LoadingButton, PinnedBar, ScrollWithPinnedBar, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import SectionHeading from "../../components/SectionHeading";
import { FINISH_VISIT_COPY } from "../../constants/finishVisit";
import { TEST_IDS } from "../../constants/testIds";
import { useFinishVisit } from "../../hooks/useFinishVisit";
import DishQuickAdd from "../logVisit/DishQuickAdd";
import WouldReturnPicker from "../logVisit/WouldReturnPicker";
import NeverNudgeRow from "../nudge/NeverNudgeRow";
import EditableDishRow from "./EditableDishRow";
import VoiceMemo from "./VoiceMemo";

/** Adds to a visit already saved: what was eaten (typed or spoken), the notes and whether to go back. */
export default function FinishVisitForm({ visit }: { visit: VisitWithDetails }) {
  const { colors, spacing, fontSize } = useTheme();
  const finish = useFinishVisit(visit);
  const { draft, setDraft } = finish;
  const isFull = visit.dishes.length + draft.dishes.length >= MAX_DISHES_PER_VISIT;
  return (
    <ScrollWithPinnedBar
      bar={
        <PinnedBar bottomSpacing={spacing.md} style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.xs }}>
          {finish.canSave ? null : <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{FINISH_VISIT_COPY.nothingToSave}</Text>}
          <LoadingButton disabled={!finish.canSave} isLoading={finish.isBusy} loadingText={FINISH_VISIT_COPY.saving} onPress={finish.save} testID={TEST_IDS.finishSave}>
            {FINISH_VISIT_COPY.save}
          </LoadingButton>
        </PinnedBar>
      }
      contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }}
      keyboardShouldPersistTaps="handled"
    >
      <View style={{ gap: spacing.xs }}>
        <Text accessibilityRole="header" style={{ color: colors.foreground, fontSize: fontSize.xl, fontWeight: "600" }}>
          {visit.place_name}
        </Text>
      </View>
      <View style={{ gap: spacing.md }}>
        <SectionHeading>{FINISH_VISIT_COPY.dishesHeading}</SectionHeading>
        <VoiceMemo disabled={finish.isBusy || isFull} isFinding={finish.isFinding} onTranscript={finish.onTranscript} />
        {visit.dishes.length === 0 ? null : (
          <View style={{ gap: spacing.xs }}>
            <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{FINISH_VISIT_COPY.savedDishesHeading}</Text>
            {visit.dishes.map((dish) => (
              <Text key={dish.id} style={{ color: colors.foreground, fontSize: fontSize.md }}>
                {dish.name}
              </Text>
            ))}
          </View>
        )}
        {draft.dishes.length === 0 ? null : (
          <View style={{ gap: spacing.sm }}>
            <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{FINISH_VISIT_COPY.toAddNote}</Text>
            {draft.dishes.map((dish) => (
              <EditableDishRow
                disabled={finish.isBusy}
                dish={dish}
                key={dish.client_id}
                onChange={(changed) => setDraft((current) => ({ ...current, dishes: current.dishes.map((existing) => (existing.client_id === changed.client_id ? changed : existing)) }))}
                onRemove={(clientId) => setDraft((current) => ({ ...current, dishes: current.dishes.filter((existing) => existing.client_id !== clientId) }))}
              />
            ))}
          </View>
        )}
        <DishQuickAdd isFull={isFull} onAdd={(dish) => setDraft((current) => ({ ...current, dishes: [...current.dishes, dish] }))} />
      </View>
      <View style={{ gap: spacing.md }}>
        <SectionHeading>{FINISH_VISIT_COPY.notesHeading}</SectionHeading>
        <FormField
          counter={characterCount(draft.notes, VISIT_NOTES_MAX_LENGTH)}
          editable={!finish.isBusy}
          label={FINISH_VISIT_COPY.notesLabel}
          maxLength={VISIT_NOTES_MAX_LENGTH}
          multiline
          onChangeText={(notes) => setDraft((current) => ({ ...current, notes }))}
          placeholder={FINISH_VISIT_COPY.notesPlaceholder}
          testID={TEST_IDS.finishNotes}
          value={draft.notes}
        />
      </View>
      <View style={{ gap: spacing.md }}>
        <SectionHeading>{FINISH_VISIT_COPY.wouldReturnHeading}</SectionHeading>
        <WouldReturnPicker onChange={(wouldReturn) => setDraft((current) => ({ ...current, wouldReturn }))} value={draft.wouldReturn} />
      </View>
      <NeverNudgeRow placeId={visit.place_id} />
    </ScrollWithPinnedBar>
  );
}
