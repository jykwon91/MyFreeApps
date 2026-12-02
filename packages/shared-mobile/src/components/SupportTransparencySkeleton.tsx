import { View } from "react-native";
import { useTheme } from "../theme/useTheme";
import LoadingRegion from "./LoadingRegion";
import SettingsCard from "./SettingsCard";
import Skeleton from "./Skeleton";

const HEADING_WIDTH = "60%";
const HEADING_HEIGHT = 20;
const FIGURE_LABEL_WIDTH = "35%";
const FIGURE_VALUE_WIDTH = "20%";
const FIGURE_HEIGHT = 16;
const BAR_HEIGHT = 6;
const STATUS_WIDTH = "70%";

/** The running-costs card while its figures load: the heading, the two figure rows, the bar and the status line. */
export default function SupportTransparencySkeleton() {
  const { spacing } = useTheme();
  return (
    <LoadingRegion>
      <SettingsCard>
        <Skeleton height={HEADING_HEIGHT} width={HEADING_WIDTH} />
        <View style={{ gap: spacing.xs }}>
          {[0, 1].map((row) => (
            <View key={row} style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Skeleton height={FIGURE_HEIGHT} width={FIGURE_LABEL_WIDTH} />
              <Skeleton height={FIGURE_HEIGHT} width={FIGURE_VALUE_WIDTH} />
            </View>
          ))}
        </View>
        <Skeleton height={BAR_HEIGHT} />
        <Skeleton height={FIGURE_HEIGHT} width={STATUS_WIDTH} />
      </SettingsCard>
    </LoadingRegion>
  );
}
