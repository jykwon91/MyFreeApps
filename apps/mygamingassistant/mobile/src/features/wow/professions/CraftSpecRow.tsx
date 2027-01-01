import { specChain } from "@mygamingassistant/api-client/wow/crafting/craftSpecs";
import { SPEC_ROW_TEXT } from "@mygamingassistant/api-client/wow/data/professions/crafting/specRowText";
import type { SourceLookup } from "@mygamingassistant/api-client/wow/data/sourceDecode";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import type { CraftSpecRecord } from "@mygamingassistant/api-client/wow/types/crafting";
import type { CraftingSpecs } from "@mygamingassistant/api-client/wow/types/craftingSpecs";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import TriangleAlert from "lucide-react-native/icons/triangle-alert";
import { Text, View } from "react-native";
import { PROFESSIONS_TEST_IDS } from "../../../constants/wowProfessions";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import CraftSpecChoiceItem from "./CraftSpecChoiceItem";

interface CraftSpecRowProps {
  specs: CraftingSpecs;
  records: readonly CraftSpecRecord[];
  sources: SourceLookup;
  faction: PlayerFaction;
  /** Null = not chosen yet. */
  chosen: string | null;
}

/** "At 200: choose a specialization": a break in the route where it forks. */
export default function CraftSpecRow({ specs, records, sources, faction, chosen }: CraftSpecRowProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const picked = new Set(chosen === null ? [] : specChain(specs, chosen).map((choice) => choice.id));
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.muted }} testID={PROFESSIONS_TEST_IDS.specDecision}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
        {`${SPEC_ROW_TEXT.heading(specs.forkAt)} `}
        <Text style={{ fontWeight: "400", color: colors.mutedForeground }}>{SPEC_ROW_TEXT.needsLevel(specs.level)}</Text>
      </Text>
      {specs.confidence === "unconfirmed" ? (
        <View style={{ alignSelf: "flex-start" }}>
          <ProvenanceBadge provenance={PROVENANCE.unconfirmed} />
        </View>
      ) : null}
      <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>{specs.intro}</Text>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.xs }}>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ paddingTop: spacing.xs }}>
          <TriangleAlert color={colors.mutedForeground} size={fontSize.md} />
        </View>
        <Text style={{ flex: 1, fontSize: fontSize.sm, color: colors.foreground }}>{specs.unlearnWarning}</Text>
      </View>
      {specs.choices.map((choice) => (
        <CraftSpecChoiceItem
          chosen={picked.has(choice.id)}
          choice={choice}
          faction={faction}
          key={choice.id}
          record={records.find((record) => record.spell === choice.spell)}
          sources={sources}
        />
      ))}
    </View>
  );
}
