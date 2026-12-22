import { FARM_TEXT, SHOWN_FARM_MOBS } from "@mygamingassistant/api-client/wow/data/farm/farmConfig";
import { farmFitMobs, farmLowerText, farmNoneFitText, farmRankedIntro } from "@mygamingassistant/api-client/wow/lib/farm/farmText";
import type { FarmDrop } from "@mygamingassistant/api-client/wow/types/farm/farmDrop";
import type { FarmLookup } from "@mygamingassistant/api-client/wow/types/farm/farmLookup";
import type { FarmMaterial } from "@mygamingassistant/api-client/wow/types/farm/farmMaterial";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import FarmMobList from "./FarmMobList";

interface FarmRankedMobsProps {
  material: FarmMaterial;
  drop: FarmDrop;
  farm: FarmLookup;
  faction: PlayerFaction;
  level: number | null;
  /** Leave out the mobs too high for the level. */
  fitsOnly: boolean;
}

/** The mobs worth farming, highest drop chance first, and how many kills the first takes. */
export default function FarmRankedMobs({ material, drop, farm, faction, level, fitsOnly }: FarmRankedMobsProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const mobs = farmFitMobs(drop.mobs, level, fitsOnly);
  const [best] = mobs;
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  if (!best) return level === null ? null : <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{farmNoneFitText(drop, level)}</Text>;
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={muted}>{farmRankedIntro(material.need, best)}</Text>
      {drop.outlier && best === drop.mobs[0] ? (
        <Text style={{ padding: spacing.md, borderWidth: 1, borderStyle: "dashed", borderRadius: radius.md, borderColor: colors.border, fontSize: fontSize.md, color: colors.foreground }}>{FARM_TEXT.outlier}</Text>
      ) : null}
      <FarmMobList faction={faction} farm={farm} level={level} mobs={mobs} shown={SHOWN_FARM_MOBS} />
      {drop.lower > 0 ? <Text style={muted}>{farmLowerText(drop.lower)}</Text> : null}
    </View>
  );
}
