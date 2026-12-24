import type { PickTarget } from "@mygamingassistant/api-client/wow/worldMap/trip";
import { Banner, useTheme } from "@platform/mobile";
import { ScrollView, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DIRECTIONS_PICK_BANNER, DIRECTIONS_STRIP_MAX_SHARE, DIRECTIONS_TEST_IDS } from "../../../../constants/wowDirections";

interface DirectionsPickBannerProps {
  target: PickTarget;
  /** The map on screen is a zone's (or a city's), where a tap sets the spot; otherwise it says to open a zone first. */
  isZoneMap: boolean;
  onCancel: () => void;
}

/** Under the map while a spot is being chosen: what a tap does, and Cancel. It takes the place of the route's strip, so the map keeps its room. */
export default function DirectionsPickBanner({ target, isZoneMap, onCancel }: DirectionsPickBannerProps) {
  const { colors, spacing } = useTheme();
  const { height } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  const words = isZoneMap ? DIRECTIONS_PICK_BANNER.zone : DIRECTIONS_PICK_BANNER.wide;
  return (
    <ScrollView
      contentContainerStyle={{ padding: spacing.md, paddingBottom: spacing.md + bottom }}
      style={{ flexGrow: 0, maxHeight: height * DIRECTIONS_STRIP_MAX_SHARE, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.card }}
      testID={DIRECTIONS_TEST_IDS.pickBanner}
    >
      <Banner actions={[{ label: DIRECTIONS_PICK_BANNER.cancel, accessibilityHint: DIRECTIONS_PICK_BANNER.cancelHint, onPress: onCancel }]} message={words[target]} tone="info" />
    </ScrollView>
  );
}
