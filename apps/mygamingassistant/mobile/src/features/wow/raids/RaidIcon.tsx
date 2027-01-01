import { useImageFailed } from "@mygamingassistant/api-client/wow/hooks/useImageFailed";
import { useTheme } from "@platform/mobile";
import { Image } from "expo-image";
import { View } from "react-native";
import { RAID_ICON_SIZE, RAID_TEST_IDS } from "../../../constants/wowRaid";
import { raidIconUri } from "../../../utils/raidUris";

interface RaidIconProps {
  /** The icon's name in the bot's set: "warrior_fury", "role_tank", "status_late"… */
  name: string;
  /** The page's `icons_version`, so a new set is never served from an old cache. */
  version: string;
}

/** One of the bot's icons, hidden from a screen reader (the words beside it say what it shows). A failed one leaves a box of its size, so rows never shift. */
export default function RaidIcon({ name, version }: RaidIconProps) {
  const { colors, radius } = useTheme();
  const uri = raidIconUri(name, version);
  const { failed, onError } = useImageFailed(uri);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: RAID_ICON_SIZE, height: RAID_ICON_SIZE, borderRadius: radius.sm, overflow: "hidden", backgroundColor: failed ? colors.muted : undefined }}
      testID={RAID_TEST_IDS.icon}
    >
      {failed ? null : <Image cachePolicy="memory-disk" onError={onError} source={{ uri }} style={{ width: "100%", height: "100%" }} />}
    </View>
  );
}
