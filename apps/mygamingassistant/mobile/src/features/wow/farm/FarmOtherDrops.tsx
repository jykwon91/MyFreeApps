import { FARM_TEXT } from "@mygamingassistant/api-client/wow/data/farm/farmConfig";
import { farmLeftOutSummary, farmUnplacedText, farmWorldText } from "@mygamingassistant/api-client/wow/lib/farm/farmText";
import type { FarmDrop } from "@mygamingassistant/api-client/wow/types/farm/farmDrop";
import type { FarmLookup } from "@mygamingassistant/api-client/wow/types/farm/farmLookup";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { FARM_TEST_IDS } from "../../../constants/wowFarm";
import FarmDisclosure from "./FarmDisclosure";
import FarmLeftOutLists from "./FarmLeftOutLists";

interface FarmOtherDropsProps {
  drop: FarmDrop;
  farm: FarmLookup;
  faction: PlayerFaction;
  level: number | null;
  /** Starts open: there's no ranked mob and nothing easier. */
  defaultOpen: boolean;
}

/** Everything else that drops it, kept out of the ranking and saying why. */
export default function FarmOtherDrops({ drop, farm, faction, level, defaultOpen }: FarmOtherDropsProps) {
  const { colors, spacing, fontSize } = useTheme();
  const summary = farmLeftOutSummary(drop);
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View style={{ gap: spacing.sm }} testID={FARM_TEST_IDS.others}>
      {summary ? (
        <FarmDisclosure defaultOpen={defaultOpen} label={`${FARM_TEXT.otherMobs}: ${summary}`}>
          <FarmLeftOutLists drop={drop} farm={farm} faction={faction} level={level} />
        </FarmDisclosure>
      ) : null}
      {drop.unplaced ? <Text style={muted}>{farmUnplacedText(drop.unplaced)}</Text> : null}
      {drop.world ? <Text style={muted}>{farmWorldText(drop.world)}</Text> : null}
    </View>
  );
}
