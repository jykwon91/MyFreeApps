import { ITEM_SOURCES_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemSourcesCopy";
import type { ObjectSpot } from "@mygamingassistant/api-client/wow/types/recipeSources";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import DirectionsLink from "../shared/DirectionsLink";
import SourceRowFrame from "./SourceRowFrame";
import SpotLine from "./SpotLine";

interface ObjectSpotRowProps {
  object: ObjectSpot;
  /** e.g. "Horde territory": the spot is on the other faction's ground. */
  warning?: string;
  /** Says which container; only needed when several kinds are listed together. */
  named?: boolean;
}

/** "73 in Stranglethorn Vale", where most of them are, and Directions there. */
export default function ObjectSpotRow({ object, warning = "", named = false }: ObjectSpotRowProps) {
  const { colors, fontSize } = useTheme();
  const { name, count, spot } = object;
  return (
    <SourceRowFrame>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>
        {named ? `${name} · ` : ""}
        {ITEM_SOURCES_COPY.countIn(count, spot.zoneName)}
      </Text>
      <SpotLine lead={ITEM_SOURCES_COPY.mostAtLead} spot={spot} warning={warning} />
      <DirectionsLink name={`${name}, ${spot.zoneName}`} spot={spot} />
    </SourceRowFrame>
  );
}
