import ChoiceSelect from "@/games/wow-forever/components/shared/ChoiceSelect";
import ClassSelect from "@/games/wow-forever/components/shared/ClassSelect";
import MultiChoiceChips from "@/games/wow-forever/components/shared/MultiChoiceChips";
import SegmentedToggle from "@/games/wow-forever/components/shared/SegmentedToggle";
import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { PLAYER_FACTION_OPTIONS } from "@mygamingassistant/api-client/wow/data/playerFactionOptions";
import {
  REPUTATION_PROFESSION_LABEL,
  REPUTATION_PROFESSIONS,
  REWARD_SHOW_LABEL,
} from "@mygamingassistant/api-client/wow/data/reputation/reputationConfig";
import type { CraftingProfession } from "@mygamingassistant/api-client/wow/types/crafting";
import type { ReputationFaction } from "@mygamingassistant/api-client/wow/types/reputation/reputationFaction";
import type { ReputationFilters } from "@mygamingassistant/api-client/wow/types/reputation/reputationFilters";
import { REWARD_SHOW, type RewardShow } from "@mygamingassistant/api-client/wow/types/reputation/rewardShow";
import type { RewardTag } from "@mygamingassistant/api-client/wow/types/reputation/rewardTag";
import type { RewardViewer } from "@mygamingassistant/api-client/wow/types/reputation/rewardViewer";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";

interface ReputationFiltersBarProps {
  viewer: RewardViewer;
  onClassChange: (classId: WowClassId) => void;
  onFactionChange: (faction: PlayerFaction) => void;
  onProfessionsChange: (professions: CraftingProfession[]) => void;
  filters: ReputationFilters;
  onChange: (patch: Partial<ReputationFilters>) => void;
  factions: readonly ReputationFaction[];
  tagCounts: Readonly<Record<RewardTag, number>>;
}

function showCount(show: RewardShow, counts: Readonly<Record<RewardTag, number>>): number {
  if (show === REWARD_SHOW.mine) return counts.class + counts.profession + counts.general;
  if (show === REWARD_SHOW.all) return counts.class + counts.profession + counts.general + counts.other;
  return counts[show];
}

/** Who you are (class, side, professions — your saved choices) and what to show (tag, faction). */
export default function ReputationFiltersBar({
  viewer,
  onClassChange,
  onFactionChange,
  onProfessionsChange,
  filters,
  onChange,
  factions,
  tagCounts,
}: ReputationFiltersBarProps) {
  const factionIds = factions.map((f) => String(f.id));
  const factionLabels = Object.fromEntries(factions.map((f) => [String(f.id), f.name]));
  const factionValue = factionIds.find((id) => id === String(filters.factionId));
  const showOptions = Object.values(REWARD_SHOW).map((id) => ({ id, label: `${REWARD_SHOW_LABEL[id]} (${showCount(id, tagCounts)})` }));
  return (
    <div className="space-y-3 rounded-xl border bg-card p-3 sm:p-4" data-testid="reputation-filters">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <label htmlFor="reputation-class" className="text-sm font-medium">
            Your class
          </label>
          <ClassSelect id="reputation-class" value={viewer.classId} onChange={onClassChange} />
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-sm font-medium">Your side</span>
          <SegmentedToggle label="Your side" options={PLAYER_FACTION_OPTIONS} value={viewer.faction} onChange={onFactionChange} />
        </div>
      </div>
      <MultiChoiceChips
        legend="Your professions"
        options={REPUTATION_PROFESSIONS}
        labels={REPUTATION_PROFESSION_LABEL}
        value={viewer.professions}
        onChange={onProfessionsChange}
      />
      <div className="space-y-1">
        <span className="text-sm font-medium">Show</span>
        <SegmentedToggle
          label="Show"
          options={showOptions}
          value={filters.show}
          onChange={(show) => onChange({ show })}
          className="flex flex-wrap"
        />
      </div>
      <ChoiceSelect
        id="reputation-faction"
        label="Faction"
        options={factionIds}
        labels={factionLabels}
        value={factionValue}
        onChange={(id) => onChange({ factionId: id === undefined ? null : Number(id) })}
        emptyLabel="Every faction"
      />
    </div>
  );
}
