import { findClass } from "@mygamingassistant/api-client/wow/data/classes";
import { playerFactionLabel } from "@mygamingassistant/api-client/wow/data/playerFactionOptions";
import type { PlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import type { WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import MapPin from "lucide-react-native/icons/map-pin";
import { Pressable, Text, View } from "react-native";
import { MAP_BUTTON_ICON_SIZE, MAP_MESSAGES, MAP_TEST_IDS } from "../../../constants/wowMap";
import { PRESSED_OPACITY } from "../../../constants/wowFade";

interface WhereSummaryRowProps {
  data: WorldMapData;
  settings: PlayerSettings;
  onPress: () => void;
}

/** One line of who and where you are ("Elwynn Forest · Alliance warlock · level 12"), opening the sheet that changes it. */
export default function WhereSummaryRow({ data, settings, onPress }: WhereSummaryRowProps) {
  const { colors, spacing, fontSize, radius } = useTheme();
  const zone = settings.zoneId === null ? undefined : data.zoneById.get(settings.zoneId);
  const who = [playerFactionLabel(settings.faction), findClass(settings.classId)?.name.toLowerCase()].filter(Boolean).join(" ");
  const parts = [zone?.name ?? MAP_MESSAGES.whereUnset, who, settings.level === null ? null : MAP_MESSAGES.level(settings.level)].filter(Boolean);
  const summary = parts.join(" · ");
  return (
    <Pressable
      accessibilityHint={MAP_MESSAGES.whereHint}
      accessibilityLabel={`${MAP_MESSAGES.whereLabel}: ${summary}`}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({ minHeight: MIN_TOUCH_TARGET, flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.md, borderWidth: 1, borderColor: zone ? colors.border : colors.primary, backgroundColor: colors.card, opacity: pressed ? PRESSED_OPACITY : 1 })}
      testID={MAP_TEST_IDS.where}
    >
      <MapPin color={zone ? colors.mutedForeground : colors.primary} size={MAP_BUTTON_ICON_SIZE} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: fontSize.sm, color: colors.foreground, fontWeight: zone ? "400" : "600" }}>
          {summary}
        </Text>
      </View>
    </Pressable>
  );
}
