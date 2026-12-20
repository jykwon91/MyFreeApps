import type { PriceBook } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import type { CraftingRank } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftingTrainers";
import { CLASSIC_ROUTE_TAG } from "@mygamingassistant/api-client/wow/data/provenance/provenanceTags";
import type { CraftingFile, CraftingProfession, ResolvedRouteEntry, TrainerSkills } from "@mygamingassistant/api-client/wow/types/crafting";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { ROW_STATE, type RowState } from "../../../constants/wowProfessions";
import { PROFESSIONS_MESSAGES } from "../../../constants/wowProfessions";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import CraftOptionsRow from "./CraftOptionsRow";
import CraftRankRow from "./CraftRankRow";
import CraftRouteRow from "./CraftRouteRow";

interface CraftRouteListProps {
  entries: readonly ResolvedRouteEntry[];
  ranks: readonly CraftingRank[];
  /** Index of the row for your skill; null = no skill given. */
  current: number | null;
  trainerSkills: TrainerSkills;
  faction: PlayerFaction;
  zoneId: number | null;
  profession: CraftingProfession;
  professionLabel: string;
  file: Pick<CraftingFile, "recipes">;
  showEffects: boolean;
  priceBook: PriceBook | null;
}

function stateOf(index: number, current: number | null): RowState {
  if (current === null || index > current) return ROW_STATE.ahead;
  return index === current ? ROW_STATE.current : ROW_STATE.done;
}

/** The route, with each rank-up as a banner before the row it is needed in. */
export default function CraftRouteList({ entries, ranks, current, trainerSkills, faction, zoneId, profession, professionLabel, file, showEffects, priceBook }: CraftRouteListProps) {
  const { colors, spacing, fontSize } = useTheme();
  const tools = new Set(entries.flatMap((e) => (e.kind === "craft" && e.recipe.tool ? [e.recipe.tool.id] : [])));
  const pending = [...ranks];
  const rows: ReactNode[] = [];
  entries.forEach((entry, index) => {
    while (pending.length && pending[0].skill < entry.step.to) {
      const rank = pending.shift() as CraftingRank;
      rows.push(<CraftRankRow faction={faction} key={`rank-${rank.skill}`} professionLabel={professionLabel} rank={rank} zoneId={zoneId} />);
    }
    const state = stateOf(index, current);
    if (entry.kind === "options") {
      rows.push(
        <CraftOptionsRow
          file={file}
          key={`options-${entry.step.from}`}
          priceBook={priceBook}
          profession={profession}
          professionLabel={professionLabel}
          recipes={entry.recipes}
          showEffect={showEffects}
          state={state}
          step={entry.step}
          trainerSkills={trainerSkills}
        />,
      );
      return;
    }
    rows.push(
      <CraftRouteRow
        entry={entry}
        file={file}
        key={`${entry.step.from}-${entry.step.spell}`}
        makesTool={entry.recipe.creates !== undefined && tools.has(entry.recipe.creates.id)}
        priceBook={priceBook}
        profession={profession}
        professionLabel={professionLabel}
        showEffect={showEffects}
        state={state}
      />,
    );
  });
  return (
    <View style={{ gap: spacing.md }}>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{PROFESSIONS_MESSAGES.makeAboutNote}</Text>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
        {PROFESSIONS_MESSAGES.materialsSourceNote} <ProvenanceBadge {...CLASSIC_ROUTE_TAG} />
      </Text>
      {rows}
    </View>
  );
}
