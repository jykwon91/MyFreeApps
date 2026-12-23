import { GUILD_HELP_TEXT, HELP_MODE_LABELS, HELP_MODES, HELP_TYPE_LABELS, HELP_TYPES } from "@mygamingassistant/api-client/wow/data/guild/guildHelpConfig";
import { GUILD_HELP_PHONE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildHelpPhoneCopy";
import { GUILD_RESIST_PHONE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildResistPhoneCopy";
import { memberFullName } from "@mygamingassistant/api-client/wow/lib/guild/guildMembers";
import type { GuildHelpFilters as Filters } from "@mygamingassistant/api-client/wow/types/guild/guildHelpFilters";
import type { GuildHelpMember } from "@mygamingassistant/api-client/wow/types/guild/guildHelpMember";
import { ChipButton, useTheme, type SheetOption } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import { GUILD_FIELD_BASIS, GUILD_TEST_IDS } from "../../../../constants/wowGuild";
import OptionPickerField from "../../shared/OptionPickerField";
import TextLink from "../../shared/TextLink";
import { helpFilterCount, helpFilterSummary } from "../../../../utils/guildHelpFilterSummary";
import GuildHelpChipGroup from "./GuildHelpChipGroup";

const TYPE_OPTIONS = HELP_TYPES.map((type) => ({ value: type, label: HELP_TYPE_LABELS[type] }));
const MODE_OPTIONS = HELP_MODES.map((mode) => ({ value: mode, label: HELP_MODE_LABELS[mode] }));

interface GuildHelpFiltersProps {
  members: readonly GuildHelpMember[];
  filters: Filters;
  onChange: (patch: Partial<Filters>) => void;
  /** The Resistance fights view: PvE only and level 60 members only, so those two controls are not offered. */
  isPveOnly?: boolean;
}

/**
 * The Help tab's controls. The match type is always in reach; the score, level and member filters fold into "Filters (N)" (open when a link set one),
 * and a line under the fold says what is set, so the cards aren't pushed off the first screen.
 */
export default function GuildHelpFilters({ members, filters, onChange, isPveOnly = false }: GuildHelpFiltersProps) {
  const { colors, spacing, fontSize } = useTheme();
  const count = helpFilterCount(filters);
  const [isOpen, setIsOpen] = useState(count > 0);
  const crafters = members.filter((member) => member.professions.length > 0);
  const madeBy: SheetOption<string>[] = [{ value: "", label: GUILD_HELP_TEXT.madeByAnyone }, ...crafters.map((member) => ({ value: member.slug, label: memberFullName(member) }))];
  const helpFor: SheetOption<string>[] = [{ value: "", label: GUILD_HELP_TEXT.forEveryone }, ...members.map((member) => ({ value: member.slug, label: memberFullName(member) }))];
  const summary = helpFilterSummary(filters, members);
  return (
    <View style={{ gap: spacing.sm }} testID={GUILD_TEST_IDS.helpFilters}>
      <GuildHelpChipGroup chipLabel={(label) => `${GUILD_HELP_PHONE_COPY.typeLabel} ${label}`} groupLabel={GUILD_HELP_PHONE_COPY.typeLabel} onPick={(type) => onChange({ type })} options={TYPE_OPTIONS} value={filters.type} />
      <TextLink accessibilityLabel={`${GUILD_HELP_PHONE_COPY.filtersButton(count)}. ${isPveOnly ? GUILD_RESIST_PHONE_COPY.filtersHint : GUILD_HELP_PHONE_COPY.filtersHint}`} isExpanded={isOpen} label={GUILD_HELP_PHONE_COPY.filtersButton(count)} onPress={() => setIsOpen(!isOpen)} />
      {isOpen ? (
        <View style={{ gap: spacing.md }}>
          {isPveOnly ? null : (
            <>
              <GuildHelpChipGroup chipLabel={(label) => `${GUILD_HELP_TEXT.modeLabel} ${label}`} groupLabel={GUILD_HELP_TEXT.modeLabel} onPick={(mode) => onChange({ mode })} options={MODE_OPTIONS} value={filters.mode} />
              <View style={{ flexDirection: "row" }}>
                <ChipButton accessibilityLabel={`${GUILD_HELP_TEXT.maxLevelOnly}. ${GUILD_HELP_PHONE_COPY.levelChipHint}`} isChecked={filters.maxLevelOnly} label={GUILD_HELP_TEXT.maxLevelOnly} onPress={() => onChange({ maxLevelOnly: !filters.maxLevelOnly })} />
              </View>
            </>
          )}
          {members.length > 0 ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md }}>
              <View style={{ flexGrow: 1, flexBasis: GUILD_FIELD_BASIS }}>
                <OptionPickerField label={GUILD_HELP_TEXT.madeByLabel} onChange={(bySlug) => onChange({ bySlug: bySlug || null })} options={madeBy} value={filters.bySlug ?? ""} />
              </View>
              <View style={{ flexGrow: 1, flexBasis: GUILD_FIELD_BASIS }}>
                <OptionPickerField label={GUILD_HELP_TEXT.forLabel} onChange={(forSlug) => onChange({ forSlug: forSlug || null })} options={helpFor} value={filters.forSlug ?? ""} />
              </View>
            </View>
          ) : null}
        </View>
      ) : summary ? (
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={GUILD_TEST_IDS.helpSummary}>
          {summary}
        </Text>
      ) : null}
    </View>
  );
}
