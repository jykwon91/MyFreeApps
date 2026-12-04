import { blizzardStatusUrl } from "@mygamingassistant/api-client/wow/lib/serverStatus/blizzardStatusUrl";
import type { WowRegion } from "@mygamingassistant/api-client/wow/types/wowRegion";
import { MIN_TOUCH_TARGET, useOpenLink, useTheme } from "@platform/mobile";
import { Pressable, Text } from "react-native";

interface BlizzardLinkProps {
  region: WowRegion;
  label: string;
  accessibilityLabel?: string;
}

/** Opens Blizzard's own server status page for the region. */
export default function BlizzardLink({ region, label, accessibilityLabel = label }: BlizzardLinkProps) {
  const { colors, fontSize } = useTheme();
  const openLink = useOpenLink();
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="link"
      onPress={() => void openLink(blizzardStatusUrl(region))}
      style={({ pressed }) => ({ minHeight: MIN_TOUCH_TARGET, justifyContent: "center", alignSelf: "flex-start", opacity: pressed ? 0.6 : 1 })}
    >
      <Text style={{ fontSize: fontSize.sm, color: colors.primary }}>{label}</Text>
    </Pressable>
  );
}
