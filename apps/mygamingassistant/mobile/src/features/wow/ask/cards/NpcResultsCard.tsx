import { ASK_COPY } from "@mygamingassistant/api-client/wow/data/ask/askCopy";
import { npcDetailLine, npcOriginLine, npcRouteLine, npcTitleText } from "@mygamingassistant/api-client/wow/lib/ask/askCardText";
import { routeToNpcHref } from "@mygamingassistant/api-client/wow/lib/ask/askLinks";
import { poiProvenance } from "@mygamingassistant/api-client/wow/lib/provenance/poiProvenance";
import type { AskNpcCard } from "@mygamingassistant/api-client/wow/types/ask/askNpcCard";
import { useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import { ASK_MESSAGES } from "../../../../constants/wowAsk";
import MapLink from "../../shared/MapLink";
import ProvenanceBadge from "../../shared/ProvenanceBadge";
import AskCard from "./AskCard";
import AskMiniMap from "./AskMiniMap";
import AskPickRow from "./AskPickRow";

/**
 * The nearest NPCs a search found: a small map of the picked one's zone (the first one's until you pick) and the numbered
 * list. Picking a row offers the World Map on it; the route's steps are on the row, as the app has no directions yet.
 */
export default function NpcResultsCard({ card }: { card: AskNpcCard }) {
  const { colors, spacing, fontSize } = useTheme();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = card.rows.find((row) => row.poiId === selectedId) ?? null;
  const shownZone = selected ?? card.rows[0];
  const onZone = card.rows.filter((row) => row.zoneId === shownZone.zoneId);
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  const originLine = npcOriginLine(card.origin);
  return (
    <AskCard>
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: spacing.md }}>
        {originLine ? <Text style={muted}>{originLine}</Text> : null}
        <Text style={muted}>{ASK_COPY.found(card.rows.length, card.total)}</Text>
      </View>
      {card.otherFaction ? <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{ASK_COPY.otherFaction}</Text> : null}
      <AskMiniMap origin={card.origin} rows={onZone} selectedId={selectedId} zoneId={shownZone.zoneId} zoneName={shownZone.zoneName} />
      <View style={{ gap: spacing.xs }}>
        {card.rows.map((row) => {
          const routeLine = npcRouteLine(row);
          return (
            <AskPickRow
              badge={<ProvenanceBadge {...poiProvenance(row)} />}
              key={row.poiId}
              lines={[npcDetailLine(row), ...(routeLine ? [routeLine] : [])]}
              n={row.n}
              name={row.name}
              onPress={() => setSelectedId((current) => (current === row.poiId ? null : row.poiId))}
              selected={row.poiId === selectedId}
              subtitle={row.title ? npcTitleText(row) : undefined}
            />
          );
        })}
      </View>
      {selected ? <MapLink href={routeToNpcHref(selected, card.origin, card.faction)} label={ASK_COPY.routeThere} name={selected.name} /> : <Text style={muted}>{ASK_MESSAGES.pickRow}</Text>}
    </AskCard>
  );
}
