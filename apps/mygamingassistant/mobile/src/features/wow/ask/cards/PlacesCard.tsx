import { placeDetailLine } from "@mygamingassistant/api-client/wow/lib/ask/askCardText";
import { routeToPlaceHref, isRoutablePlace, zoneMapHref } from "@mygamingassistant/api-client/wow/lib/ask/askLinks";
import type { AskPlaceRow } from "@mygamingassistant/api-client/wow/types/ask/askPlaceRow";
import type { AskPlacesCard } from "@mygamingassistant/api-client/wow/types/ask/askPlacesCard";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import MapLink from "../../shared/MapLink";
import AskCard from "./AskCard";

/** A town or building opens the map on it (the website routes there); a zone or city opens its map. */
function placeHref(row: AskPlaceRow): string {
  return isRoutablePlace(row) ? routeToPlaceHref(row) : zoneMapHref(row.zoneId);
}

/** Places by name, each with the World Map on it. */
export default function PlacesCard({ card }: { card: AskPlacesCard }) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <AskCard>
      {card.rows.map((row) => (
        <View key={row.placeId} style={{ gap: spacing.xs }}>
          <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{row.name}</Text>
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{placeDetailLine(row)}</Text>
          <MapLink href={placeHref(row)} name={row.name} />
        </View>
      ))}
    </AskCard>
  );
}
