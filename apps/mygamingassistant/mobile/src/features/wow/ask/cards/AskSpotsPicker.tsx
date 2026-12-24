import { ASK_COPY } from "@mygamingassistant/api-client/wow/data/ask/askCopy";
import { routeToSpotHref } from "@mygamingassistant/api-client/wow/lib/ask/askGuideLinks";
import type { AskOrigin } from "@mygamingassistant/api-client/wow/types/ask/askOrigin";
import type { AskSpotRow } from "@mygamingassistant/api-client/wow/types/ask/askSpotRow";
import { useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import { ASK_MESSAGES } from "../../../../constants/wowAsk";
import MapLink from "../../shared/MapLink";
import ProvenanceBadge from "../../shared/ProvenanceBadge";
import AskMiniMap from "./AskMiniMap";
import AskPickRow from "./AskPickRow";

interface AskSpotsPickerProps {
  rows: readonly AskSpotRow[];
  origin: AskOrigin | null;
}

/**
 * Numbered spots on a small map of the picked one's zone (the first one's until you pick). Picking a row offers Route there (the World Map's
 * directions to that spot), and Show on the World Map with every spot marked when the row has one.
 */
export default function AskSpotsPicker({ rows, origin }: AskSpotsPickerProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = rows.find((row) => row.id === selectedId) ?? null;
  const shown = selected ?? rows[0];
  const markers = rows.filter((row) => row.zoneId === shown.zoneId).map((row) => ({ poiId: row.id, n: row.n, name: row.name, x: row.x, y: row.y }));
  return (
    <>
      <AskMiniMap origin={origin} rows={markers} selectedId={selectedId} zoneId={shown.zoneId} zoneName={shown.zoneName} />
      <View style={{ gap: spacing.xs }}>
        {rows.map((row) => (
          <AskPickRow
            badge={row.provenance ? <ProvenanceBadge {...row.provenance} /> : undefined}
            key={row.id}
            lines={[row.detail, ...(row.extra ? [row.extra] : [])]}
            n={row.n}
            name={row.name}
            onPress={() => setSelectedId((current) => (current === row.id ? null : row.id))}
            selected={row.id === selectedId}
          />
        ))}
      </View>
      {selected ? (
        <View style={{ gap: spacing.xs }}>
          <MapLink href={routeToSpotHref(selected, origin)} label={ASK_COPY.routeThere} name={selected.name} />
          {selected.mapHref ? <MapLink href={selected.mapHref} label={ASK_COPY.showOnMap} name={selected.name} /> : null}
        </View>
      ) : (
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{ASK_MESSAGES.pickRow}</Text>
      )}
    </>
  );
}
