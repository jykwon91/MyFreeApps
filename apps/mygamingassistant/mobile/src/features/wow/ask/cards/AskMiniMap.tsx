import { ASK_COPY } from "@mygamingassistant/api-client/wow/data/ask/askCopy";
import { MAP_H, MAP_W } from "@mygamingassistant/api-client/wow/data/worldMap/mapViewer";
import { askMapPins } from "@mygamingassistant/api-client/wow/lib/ask/askMapPins";
import type { AskMapRow } from "@mygamingassistant/api-client/wow/types/ask/askMapRow";
import type { AskOrigin } from "@mygamingassistant/api-client/wow/types/ask/askOrigin";
import { LoadingButton, useTheme } from "@platform/mobile";
import { Image } from "expo-image";
import { useState } from "react";
import { Text, View } from "react-native";
import { ASK_MESSAGES, ASK_PIN_COLORS, ASK_TEST_IDS } from "../../../../constants/wowAsk";
import { mapArtUrl } from "../../../../utils/mapArtUrl";
import AskMapMarker from "./AskMapMarker";

interface AskMiniMapProps {
  zoneId: number;
  zoneName: string;
  /** The card's rows on this zone. */
  rows: readonly AskMapRow[];
  selectedId: string | null;
  /** Drawn as "You" when it's on this zone. */
  origin: AskOrigin | null;
}

/**
 * A still picture of one zone's map with the card's results numbered like the list, and "You" when the start is on it.
 * Only for showing where: the list is what you pick from, and the map screen is where it opens.
 */
export default function AskMiniMap({ zoneId, zoneName, rows, selectedId, origin }: AskMiniMapProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const [failedZoneId, setFailedZoneId] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0);
  const showOrigin = origin !== null && origin.zoneId === zoneId;
  const failed = failedZoneId === zoneId;
  return (
    <View style={{ gap: spacing.sm }}>
      <View
        accessibilityLabel={ASK_MESSAGES.mapLabel(zoneName, rows.length)}
        accessibilityRole="image"
        accessible
        style={{ width: "100%", aspectRatio: MAP_W / MAP_H, overflow: "hidden", borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.muted }}
        testID={ASK_TEST_IDS.map}
      >
        <View importantForAccessibility="no-hide-descendants" style={{ flex: 1 }}>
          {failed ? null : (
            <Image
              cachePolicy="memory-disk"
              contentFit="cover"
              key={attempt}
              testID={ASK_TEST_IDS.mapImage}
              onError={() => setFailedZoneId(zoneId)}
              source={{ uri: mapArtUrl(zoneId) }}
              style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
            />
          )}
          {showOrigin ? <AskMapMarker background={ASK_PIN_COLORS.you} isPill testID={ASK_TEST_IDS.you} text={ASK_COPY.youMarker} x={origin.x} y={origin.y} /> : null}
          {askMapPins(rows, selectedId).map((pin) =>
            pin.rows.length > 1 ? (
              <AskMapMarker background={ASK_PIN_COLORS.cluster} isNudged={pin.nudged} key={pin.id} testID={ASK_TEST_IDS.cluster} text={`×${pin.rows.length}`} x={pin.x} y={pin.y} />
            ) : (
              <AskMapMarker
                background={pin.id === selectedId ? ASK_PIN_COLORS.selected : ASK_PIN_COLORS.pin}
                isSelected={pin.id === selectedId}
                key={pin.id}
                testID={ASK_TEST_IDS.pin}
                text={String(pin.rows[0].n)}
                x={pin.x}
                y={pin.y}
              />
            ),
          )}
        </View>
      </View>
      {failed ? (
        <View style={{ gap: spacing.sm }} testID={ASK_TEST_IDS.mapFailed}>
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{ASK_MESSAGES.mapFailed}</Text>
          <LoadingButton
            onPress={() => {
              setFailedZoneId(null);
              setAttempt((n) => n + 1);
            }}
            variant="secondary"
          >
            {ASK_MESSAGES.mapRetry}
          </LoadingButton>
        </View>
      ) : null}
    </View>
  );
}
