import type { RouteStep } from "@mygamingassistant/api-client/wow/data/professions/professionTypes";
import { listedRankTrainers } from "@mygamingassistant/api-client/wow/data/professions/rankTrainers";
import { forFaction } from "@mygamingassistant/api-client/wow/lib/forFaction";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import { milestoneNpc } from "@mygamingassistant/api-client/wow/lib/milestoneNpc";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PROFESSION_ICON_SIZE, PROFESSIONS_MESSAGES, PROFESSIONS_TEST_IDS } from "../../../constants/wowProfessions";
import ItemNameLink from "../items/ItemNameLink";
import GameIcon from "./GameIcon";
import ProvenanceBadge from "./ProvenanceBadge";
import RankTrainerList from "./RankTrainerList";
import TrainerLine from "./TrainerLine";
import { useWowIconFileContext } from "./wowIconFileContext";

interface RouteStepRowProps {
  step: RouteStep;
  faction: PlayerFaction;
  /** A badge on every unconfirmed row is noise when most are: the list says it once instead. */
  showChip: boolean;
  materialsLabel: string;
  sourceLabel: string;
  zoneId: number | null;
}

/** One row of a hand-written route (Cooking, Fishing, a gathering profession): a recipe or spot with what it takes and where from, or a milestone (a new rank) with who teaches it. */
export default function RouteStepRow({ step, faction, showChip, materialsLabel, sourceLabel, zoneId }: RouteStepRowProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const icons = useWowIconFileContext();
  const body = { fontSize: fontSize.sm, color: colors.foreground };
  const small = { fontSize: fontSize.sm, color: colors.mutedForeground };
  const chip = showChip && step.confidence === "unconfirmed" ? <ProvenanceBadge provenance={PROVENANCE.unconfirmed} /> : null;
  const frame = { gap: spacing.xs, padding: spacing.md, borderRadius: radius.md };

  if (step.kind === "milestone") {
    const npc = milestoneNpc(step, faction);
    return (
      <View style={{ ...frame, backgroundColor: colors.muted }} testID={PROFESSIONS_TEST_IDS.rank}>
        <Text style={{ ...small, textTransform: "uppercase" }}>{`${PROFESSIONS_MESSAGES.milestone} · skill ${step.skill}`}</Text>
        <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
          {step.name}
        </Text>
        {chip ? <View style={{ alignSelf: "flex-start" }}>{chip}</View> : null}
        <Text style={body}>{forFaction(step.detail, faction)}</Text>
        {step.teaches ? <RankTrainerList label={`${step.teaches.rank} ${step.teaches.profession}`} trainers={listedRankTrainers(step.teaches.profession, step.teaches.rank)[faction]} zoneId={zoneId} /> : null}
        {npc ? <TrainerLine npc={npc} /> : null}
      </View>
    );
  }

  return (
    <View style={{ ...frame, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card }} testID={PROFESSIONS_TEST_IDS.row}>
      <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
        {`${step.skill} · ${step.name}`}
      </Text>
      {chip ? <View style={{ alignSelf: "flex-start" }}>{chip}</View> : null}
      {step.note ? <Text style={small}>{step.note}</Text> : null}
      <Text style={body}>
        <Text style={small}>{`${materialsLabel}: `}</Text>
        {forFaction(step.materials, faction)}
      </Text>
      {step.mats?.map((mat) => (
        <View key={mat.id} style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <GameIcon icon={icons ? itemIcon(mat.id, icons) : null} kind="item" size={PROFESSION_ICON_SIZE} />
          <ItemNameLink itemId={mat.id} name={mat.name} />
        </View>
      ))}
      <Text style={body}>
        <Text style={small}>{`${sourceLabel}: `}</Text>
        {forFaction(step.source, faction)}
      </Text>
    </View>
  );
}
