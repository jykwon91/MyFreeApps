import { useImageFailed } from "@mygamingassistant/api-client/wow/hooks/useImageFailed";
import { useTheme } from "@platform/mobile";
import { Image } from "expo-image";
import { View } from "react-native";
import { RAID_BANNER_ASPECT_RATIO, RAID_TEST_IDS } from "../../../constants/wowRaid";

/** The raid's built-in art in a 4:1 box, so nothing shifts as it loads. Decorative: hidden from a screen reader. A failed one leaves the box. */
export default function RaidBanner({ uri }: { uri: string }) {
  const { colors } = useTheme();
  const { failed, onError } = useImageFailed(uri);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: "100%", aspectRatio: RAID_BANNER_ASPECT_RATIO, backgroundColor: colors.muted }}
      testID={RAID_TEST_IDS.banner}
    >
      {failed ? null : <Image cachePolicy="memory-disk" contentFit="cover" onError={onError} source={{ uri }} style={{ width: "100%", height: "100%" }} />}
    </View>
  );
}
