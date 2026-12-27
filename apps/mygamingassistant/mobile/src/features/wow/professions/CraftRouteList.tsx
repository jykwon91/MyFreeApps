import { routeItems } from "@mygamingassistant/api-client/wow/crafting/routeItems";
import type { PriceBook } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { specNameMap } from "@mygamingassistant/api-client/wow/crafting/specNameMap";
import type { CraftingRank } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftingTrainers";
import { CLASSIC_ROUTE_TAG } from "@mygamingassistant/api-client/wow/data/provenance/provenanceTags";
import type { CraftPlace } from "@mygamingassistant/api-client/wow/types/craftPlace";
import type { CraftingProfession, ResolvedRouteEntry, TrainerSkills } from "@mygamingassistant/api-client/wow/types/crafting";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { useMemo, type ReactNode } from "react";
import { Text, View } from "react-native";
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
  /** Where the player is and what the guide knows about where things come from, for each material. */
  place: CraftPlace;
  showEffects: boolean;
  /** Where the route forks into specializations (the skill) and the row that says so; null when the profession has none. */
  fork: { skill: number; row: ReactNode } | null;
  priceBook: PriceBook | null;
}

/** The route, with each rank-up as a banner before the row it is needed in. */
export default function CraftRouteList({ entries, ranks, current, trainerSkills, faction, zoneId, profession, professionLabel, place, showEffects, fork, priceBook }: CraftRouteListProps) {
  const { colors, spacing, fontSize } = useTheme();
  const specNames = useMemo(() => specNameMap(place.file), [place.file]);
  const rows = routeItems(entries, ranks, current, fork?.skill ?? null).map((item) => {
    if (item.kind === "rank") {
      return <CraftRankRow faction={faction} key={`rank-${item.rank.skill}`} professionLabel={professionLabel} rank={item.rank} zoneId={zoneId} />;
    }
    if (item.kind === "fork") return fork ? <View key="fork">{fork.row}</View> : null;
    const { entry, state, makesTool } = item;
    if (entry.kind === "options") {
      return (
        <CraftOptionsRow
          place={place}
          key={`options-${entry.step.from}`}
          priceBook={priceBook}
          profession={profession}
          professionLabel={professionLabel}
          recipes={entry.recipes}
          showEffect={showEffects}
          specNames={specNames}
          state={state}
          step={entry.step}
          trainerSkills={trainerSkills}
        />
      );
    }
    return (
      <CraftRouteRow
        entry={entry}
        place={place}
        key={`${entry.step.from}-${entry.step.spell}`}
        makesTool={makesTool}
        priceBook={priceBook}
        profession={profession}
        professionLabel={professionLabel}
        showEffect={showEffects}
        state={state}
      />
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
