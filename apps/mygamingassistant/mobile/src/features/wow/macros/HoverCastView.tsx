import { MACROS_COPY } from "@mygamingassistant/api-client/wow/data/macros/macrosCopy";
import { MOUSEOVER_TEMPLATES, SPELL_NAME_MAX_LENGTH } from "@mygamingassistant/api-client/wow/data/macros/macroTemplates";
import { fillMacroTemplate } from "@mygamingassistant/api-client/wow/lib/macros/macroTemplates";
import { FIELD_PRESETS, FormField, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { MACRO_MESSAGES, MACROS_TEST_ID } from "../../../constants/wowMacros";
import { macrosViewHeading } from "../../../utils/macrosViewHeading";
import WowFormScroll from "../shared/WowFormScroll";
import MacroCard from "./MacroCard";
import MacroHowToRow from "./MacroHowToRow";
import MacrosAbout from "./MacrosAbout";
import MacroViewHeading from "./MacroViewHeading";

interface HoverCastViewProps {
  isShown: boolean;
  spell: string;
  onSpellChange: (spell: string) => void;
}

/** What hover casting is, and every hover-cast shape filled in with whatever spell is typed. */
export default function HoverCastView({ isShown, spell, onSpellChange }: HoverCastViewProps) {
  const { colors, spacing, fontSize } = useTheme();
  const body = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <WowFormScroll isShown={isShown} testID={`${MACROS_TEST_ID}-hover`}>
      <MacroHowToRow />
      <View style={{ gap: spacing.sm }}>
        <MacroViewHeading title={macrosViewHeading("hover")} />
        <Text style={body}>{MACROS_COPY.hoverIntro}</Text>
      </View>
      <FormField
        {...FIELD_PRESETS.code}
        counter={MACRO_MESSAGES.fieldLength(spell.length, SPELL_NAME_MAX_LENGTH)}
        hint={MACROS_COPY.builderSpellHint}
        label={MACROS_COPY.builderSpellLabel}
        maxLength={SPELL_NAME_MAX_LENGTH}
        onChangeText={onSpellChange}
        placeholder={MACROS_COPY.builderSpellPlaceholder}
        value={spell}
      />
      {MOUSEOVER_TEMPLATES.map((template) => (
        <MacroCard key={template.id} summary={template.useFor} text={fillMacroTemplate(template, spell)} title={template.title} />
      ))}
      <MacrosAbout />
    </WowFormScroll>
  );
}
