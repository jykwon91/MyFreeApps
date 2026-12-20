import { REPUTATION_PROFESSION_LABEL, REPUTATION_PROFESSIONS, REWARD_SHOW_LABEL } from "@mygamingassistant/api-client/wow/data/reputation/reputationConfig";
import type { CraftingProfession } from "@mygamingassistant/api-client/wow/types/crafting";
import type { ReputationFaction } from "@mygamingassistant/api-client/wow/types/reputation/reputationFaction";
import type { ReputationFilters as Filters } from "@mygamingassistant/api-client/wow/types/reputation/reputationFilters";
import { REWARD_SHOW, type RewardShow } from "@mygamingassistant/api-client/wow/types/reputation/rewardShow";
import type { RewardTag } from "@mygamingassistant/api-client/wow/types/reputation/rewardTag";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import FilterChipRow from "../../../components/filters/FilterChipRow";
import { REPUTATION_EVERY_FACTION, REPUTATION_MESSAGES, REPUTATION_TEST_IDS, REWARD_SHOW_ORDER } from "../../../constants/wowReputation";
import OptionPickerField from "../shared/OptionPickerField";
import PlayerSettingsFields from "../shared/PlayerSettingsFields";

interface ReputationFiltersProps {
  professions: readonly CraftingProfession[];
  onProfessionsChange: (professions: CraftingProfession[]) => void;
  filters: Filters;
  onChange: (patch: Partial<Filters>) => void;
  factions: readonly ReputationFaction[];
  tagCounts: Readonly<Record<RewardTag, number>>;
}

function showCount(show: RewardShow, counts: Readonly<Record<RewardTag, number>>): number {
  if (show === REWARD_SHOW.mine) return counts.class + counts.profession + counts.general;
  if (show === REWARD_SHOW.all) return counts.class + counts.profession + counts.general + counts.other;
  return counts[show];
}

const PROFESSION_OPTIONS = REPUTATION_PROFESSIONS.map((id) => ({ value: id, label: REPUTATION_PROFESSION_LABEL[id] }));

/** Who you are (side and class, saved on the phone; your professions) and what to show (tag, faction). */
export default function ReputationFilters({ professions, onProfessionsChange, filters, onChange, factions, tagCounts }: ReputationFiltersProps) {
  const { colors, spacing, radius } = useTheme();
  const showOptions = REWARD_SHOW_ORDER.map((value) => ({ value, label: `${REWARD_SHOW_LABEL[value]} (${showCount(value, tagCounts)})` }));
  const factionOptions = [
    { value: REPUTATION_EVERY_FACTION, label: REPUTATION_MESSAGES.everyFaction },
    ...factions.map((f) => ({ value: String(f.id), label: f.name })),
  ];
  const factionValue = factionOptions.some((o) => o.value === String(filters.factionId)) ? String(filters.factionId) : REPUTATION_EVERY_FACTION;
  return (
    <View
      style={{ gap: spacing.md, padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
      testID={REPUTATION_TEST_IDS.filters}
    >
      <PlayerSettingsFields withLevel={false} />
      <FilterChipRow
        label={REPUTATION_MESSAGES.professions}
        onToggle={(id) => {
          const profession = PROFESSION_OPTIONS.find((o) => o.value === id)?.value;
          if (profession) onProfessionsChange(professions.includes(profession) ? professions.filter((p) => p !== profession) : [...professions, profession]);
        }}
        options={PROFESSION_OPTIONS}
        selected={professions}
      />
      <OptionPickerField label={REPUTATION_MESSAGES.show} onChange={(show) => onChange({ show })} options={showOptions} value={filters.show} />
      <OptionPickerField
        label={REPUTATION_MESSAGES.faction}
        onChange={(id) => onChange({ factionId: id === REPUTATION_EVERY_FACTION ? null : Number(id) })}
        options={factionOptions}
        value={factionValue}
      />
    </View>
  );
}
