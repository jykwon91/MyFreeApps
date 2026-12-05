import { MACRO_MAX_LENGTH } from "@mygamingassistant/api-client/wow/data/macros/macroMaxLength";
import { MACROS_COPY } from "@mygamingassistant/api-client/wow/data/macros/macrosCopy";
import { SPELL_NAME_MAX_LENGTH } from "@mygamingassistant/api-client/wow/data/macros/macroTemplates";
import { TAG_DEFAULT_SPELL } from "@mygamingassistant/api-client/wow/data/macros/tagMacro";
import { buildTagMacro, readMobNames } from "@mygamingassistant/api-client/wow/lib/macros/tagMacro";
import { tagMacroSummary } from "@mygamingassistant/api-client/wow/lib/macros/tagMacroSummary";
import { Banner, FIELD_PRESETS, FormField, SwitchRow, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { MACRO_MESSAGES, MACRO_WARNING_ANNOUNCE_DELAY_MS, MACROS_TEST_ID } from "../../../constants/wowMacros";
import type { TagMacroDraft } from "../../../types/TagMacroDraft";
import { macrosViewHeading } from "../../../utils/macrosViewHeading";
import { mobNamesProblem } from "../../../utils/mobNamesProblem";
import WowFormScroll from "../shared/WowFormScroll";
import MacroCard from "./MacroCard";
import MacroHowToRow from "./MacroHowToRow";
import MacrosAbout from "./MacrosAbout";
import MacroViewHeading from "./MacroViewHeading";

interface TagMacroViewProps {
  draft: TagMacroDraft;
  isShown: boolean;
  onChange: (patch: Partial<TagMacroDraft>) => void;
}

/** Paste a mob's name, get a macro that targets it and casts on it the moment it appears. */
export default function TagMacroView({ draft: { names, spell, skull }, isShown, onChange }: TagMacroViewProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { names: mobs, hasExtra, hasCut } = readMobNames(names);
  const text = buildTagMacro({ mobs, spell, skull });
  return (
    <WowFormScroll isShown={isShown} testID={`${MACROS_TEST_ID}-tag`}>
      <MacroHowToRow />
      <View style={{ gap: spacing.sm }}>
        <MacroViewHeading title={macrosViewHeading("tag")} />
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{MACROS_COPY.tagIntro}</Text>
      </View>
      <FormField
        {...FIELD_PRESETS.code}
        counter={MACRO_MESSAGES.mobCount(mobs.length)}
        // Takes the hint's place, right under the box, where the keyboard can't cover it.
        error={mobNamesProblem(hasExtra, hasCut)}
        hint={MACROS_COPY.tagNamesHint}
        label={MACROS_COPY.tagNamesLabel}
        multiline
        onChangeText={(next) => onChange({ names: next })}
        placeholder={MACROS_COPY.tagNamesPlaceholder}
        value={names}
      />
      <FormField
        {...FIELD_PRESETS.code}
        counter={MACRO_MESSAGES.fieldLength(spell.length, SPELL_NAME_MAX_LENGTH)}
        label={MACROS_COPY.tagSpellLabel}
        maxLength={SPELL_NAME_MAX_LENGTH}
        onChangeText={(next) => onChange({ spell: next })}
        // What an emptied field casts.
        placeholder={TAG_DEFAULT_SPELL}
        value={spell}
      />
      <SwitchRow label={MACROS_COPY.tagSkullLabel} onValueChange={(next) => onChange({ skull: next })} value={skull} />
      <MacroCard
        notice={
          // Gone while out of sight, so its delayed reading doesn't speak over another list.
          isShown && text.length > MACRO_MAX_LENGTH ? (
            <Banner announceAfterMs={MACRO_WARNING_ANNOUNCE_DELAY_MS} message={MACROS_COPY.tooLong(text.length)} tone="warning" />
          ) : null
        }
        summary={tagMacroSummary(mobs, spell)}
        text={text}
        title={MACROS_COPY.tagMacroTitle}
      />
      <MacrosAbout />
    </WowFormScroll>
  );
}
