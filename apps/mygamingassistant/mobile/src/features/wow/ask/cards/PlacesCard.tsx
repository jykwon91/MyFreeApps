import { placeDetailLine } from "@mygamingassistant/api-client/wow/lib/ask/askCardText";
import { placeLink } from "@mygamingassistant/api-client/wow/lib/ask/askLinks";
import type { AskPlacesCard } from "@mygamingassistant/api-client/wow/types/ask/askPlacesCard";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import MapLink from "../../shared/MapLink";
import AskCard from "./AskCard";

/** Places by name, each with Route there or the World Map on it. */
export default function PlacesCard({ card }: { card: AskPlacesCard }) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <AskCard>
      {card.rows.map((row) => {
        const link = placeLink(row);
        return (
          <View key={row.placeId} style={{ gap: spacing.xs }}>
            <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{row.name}</Text>
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{placeDetailLine(row)}</Text>
            <MapLink href={link.href} label={link.label} name={row.name} />
          </View>
        );
      })}
    </AskCard>
  );
}
