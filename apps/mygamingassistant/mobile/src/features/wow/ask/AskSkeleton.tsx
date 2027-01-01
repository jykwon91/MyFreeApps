import { ASK_EXAMPLES } from "@mygamingassistant/api-client/wow/data/ask/askExamples";
import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { ASK_MESSAGES, ASK_TEST_IDS } from "../../../constants/wowAsk";

/** The screen while its map data loads: the location row, the example card with its questions, and the question box. */
export default function AskSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <LoadingRegion label={ASK_MESSAGES.loading} style={{ gap: spacing.lg }} testID={ASK_TEST_IDS.skeleton}>
      <Skeleton height={MIN_TOUCH_TARGET} />
      <View style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderStyle: "dashed", borderRadius: radius.md, borderColor: colors.border }}>
        <Skeleton height={fontSize.lg} width="60%" />
        <Skeleton height={fontSize.sm} width="40%" />
        {ASK_EXAMPLES.map((example) => (
          <Skeleton height={MIN_TOUCH_TARGET} key={example} />
        ))}
      </View>
      <View style={{ gap: spacing.sm }}>
        <Skeleton height={fontSize.sm} width="30%" />
        <Skeleton height={MIN_TOUCH_TARGET * 2} />
        <Skeleton height={MIN_TOUCH_TARGET} width="30%" />
      </View>
    </LoadingRegion>
  );
}
