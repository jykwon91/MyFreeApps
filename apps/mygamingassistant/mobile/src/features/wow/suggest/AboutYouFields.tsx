import {
  CONTEXT_ACTIVITIES,
  CONTEXT_CLASSES,
  CONTEXT_EXPERIENCES,
  CONTEXT_FACTIONS,
  CONTEXT_LEVEL_BANDS,
  CONTEXT_PROFESSIONS,
} from "@mygamingassistant/api-client/wow/data/featureRequests/featureRequestEnums";
import {
  CONTEXT_ACTIVITY_LABEL,
  CONTEXT_CLASS_LABEL,
  CONTEXT_EXPERIENCE_LABEL,
  CONTEXT_FACTION_LABEL,
  CONTEXT_LEVEL_BAND_LABEL,
  CONTEXT_PROFESSION_LABEL,
} from "@mygamingassistant/api-client/wow/data/featureRequests/featureRequestLabels";
import { SUGGEST_UI } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestUiCopy";
import type { AboutYouState } from "@mygamingassistant/api-client/wow/types/featureRequests/aboutYouState";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import ChoicePickerField from "./ChoicePickerField";
import MultiChoiceChips from "./MultiChoiceChips";

interface AboutYouFieldsProps {
  aboutYou: AboutYouState;
  disabled: boolean;
}

/** The optional answers sent with an idea: four single choices, then professions and what you mostly do. */
export default function AboutYouFields({ aboutYou, disabled }: AboutYouFieldsProps) {
  const { spacing } = useTheme();
  const { context, update } = aboutYou;
  return (
    <View style={{ gap: spacing.md }}>
      <ChoicePickerField disabled={disabled} emptyLabel={SUGGEST_UI.notSaying} label={SUGGEST_UI.fieldClass} labels={CONTEXT_CLASS_LABEL} onChange={(class_id) => update({ class_id })} options={CONTEXT_CLASSES} value={context.class_id} />
      <ChoicePickerField disabled={disabled} emptyLabel={SUGGEST_UI.notSaying} label={SUGGEST_UI.fieldLevel} labels={CONTEXT_LEVEL_BAND_LABEL} onChange={(level_band) => update({ level_band })} options={CONTEXT_LEVEL_BANDS} value={context.level_band} />
      <ChoicePickerField disabled={disabled} emptyLabel={SUGGEST_UI.notSaying} label={SUGGEST_UI.fieldExperience} labels={CONTEXT_EXPERIENCE_LABEL} onChange={(experience) => update({ experience })} options={CONTEXT_EXPERIENCES} value={context.experience} />
      <ChoicePickerField disabled={disabled} emptyLabel={SUGGEST_UI.notSaying} label={SUGGEST_UI.fieldFaction} labels={CONTEXT_FACTION_LABEL} onChange={(faction) => update({ faction })} options={CONTEXT_FACTIONS} value={context.faction} />
      <MultiChoiceChips disabled={disabled} labels={CONTEXT_PROFESSION_LABEL} legend={SUGGEST_UI.fieldProfessions} onChange={(professions) => update({ professions })} options={CONTEXT_PROFESSIONS} value={context.professions ?? []} />
      <MultiChoiceChips disabled={disabled} labels={CONTEXT_ACTIVITY_LABEL} legend={SUGGEST_UI.fieldActivities} onChange={(activities) => update({ activities })} options={CONTEXT_ACTIVITIES} value={context.activities ?? []} />
    </View>
  );
}
