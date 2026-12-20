import type { CraftingRank } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftingTrainers";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { Banner, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PROFESSIONS_MESSAGES, PROFESSIONS_TEST_IDS } from "../../../constants/wowProfessions";
import { RANK_COPY } from "../../../constants/wowRank";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import RankErrand from "../shared/RankErrand";
import RankTrainerList from "../shared/RankTrainerList";

interface CraftRankRowProps {
  rank: CraftingRank;
  faction: PlayerFaction;
  professionLabel: string;
  zoneId: number | null;
}

// A book is learned and a quest is earned; every other rank is trained.
const RANK_VERB = { list: "train", dungeon: "train", book: "learn", quest: "earn" } as const;

/** "At 125: train Expert (needs level 20, raises your cap to 150)": a full-width break in the route, with who to see. */
export default function CraftRankRow({ rank, faction, professionLabel, zoneId }: CraftRankRowProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const t = rank.trainers;
  const needs = rank.level === undefined ? "" : `needs level ${rank.level}, `;
  const body = { fontSize: fontSize.sm, color: colors.foreground };
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.muted }} testID={PROFESSIONS_TEST_IDS.rank}>
      <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
        {`At ${rank.skill}: ${RANK_VERB[t.kind]} ${rank.name} ${professionLabel} `}
        <Text style={{ fontWeight: "400", color: colors.mutedForeground }}>{`(${needs}raises your cap to ${rank.cap}) `}</Text>
      </Text>
      {/* On its own line: inline, the pill touches the heading's last line. */}
      {rank.confidence === "unconfirmed" ? (
        <View style={{ alignSelf: "flex-start" }}>
          <ProvenanceBadge provenance={PROVENANCE.unconfirmed} />
        </View>
      ) : null}
      {t.kind === "list" ? <RankTrainerList label={`${rank.name} ${professionLabel}`} trainers={t.trainers[faction]} zoneId={zoneId} /> : null}
      {t.kind === "book" ? <RankErrand text={RANK_COPY.buy(t.book, t.price)} npc={t.vendors[faction]} trip={t.trip[faction]} /> : null}
      {t.kind === "quest" ? <RankErrand text={RANK_COPY.quest(t.quest)} detail={t.detail[faction]} npc={t.givers[faction]} trip={t.trip[faction]} /> : null}
      {t.kind === "dungeon" ? <Banner message={RANK_COPY.dungeon(t.name, t.dungeon, t.detail)} tone="warning" /> : null}
      {rank.headsUp ? (
        <Text style={body}>
          <Text style={{ fontWeight: "600" }}>{PROFESSIONS_MESSAGES.headsUp}</Text>
          {rank.headsUp}
        </Text>
      ) : null}
    </View>
  );
}
