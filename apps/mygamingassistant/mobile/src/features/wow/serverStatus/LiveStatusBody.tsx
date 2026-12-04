import { SERVER_STATUS_COPY } from "@mygamingassistant/api-client/wow/data/serverStatus/serverStatusCopy";
import { wowRegionLabel } from "@mygamingassistant/api-client/wow/data/wowRegions";
import type { ServerStatusResponse } from "@mygamingassistant/api-client/wow/types/serverStatus/serverStatusResponse";
import type { WowRegion } from "@mygamingassistant/api-client/wow/types/wowRegion";
import { SectionError, StaleDataBanner, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { SERVER_STATUS_MESSAGES } from "../../../constants/serverStatus";
import BlizzardLink from "./BlizzardLink";
import CheckedLine from "./CheckedLine";
import LiveStatusSkeleton from "./LiveStatusSkeleton";
import ServerRulesetRow from "./ServerRulesetRow";
import SummaryLine from "./SummaryLine";

interface LiveStatusBodyProps {
  region: WowRegion;
  /** The chosen region's last answer. */
  data: ServerStatusResponse | undefined;
  isError: boolean;
  onRetry: () => unknown;
}

/** The live status's loading, error, empty and loaded states. */
export default function LiveStatusBody({ region, data, isError, onRetry }: LiveStatusBodyProps) {
  const { colors, spacing, fontSize } = useTheme();

  if (!data) {
    if (!isError) return <LiveStatusSkeleton />;
    return (
      <View style={{ gap: spacing.sm }}>
        <SectionError
          message={SERVER_STATUS_COPY.unreachable}
          onRetry={async () => {
            await onRetry();
          }}
          retryingLabel={SERVER_STATUS_MESSAGES.retrying}
          retryLabel={SERVER_STATUS_MESSAGES.retry}
        />
        <BlizzardLink label={SERVER_STATUS_MESSAGES.blizzardLink} region={region} />
      </View>
    );
  }

  return (
    <View style={{ gap: spacing.md }}>
      <StaleDataBanner isShown={isError} variant="note" />
      {data.rulesets.length === 0 ? (
        <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{SERVER_STATUS_MESSAGES.noServers(wowRegionLabel(region))}</Text>
      ) : (
        <>
          <SummaryLine rulesets={data.rulesets} />
          <View accessibilityLabel={SERVER_STATUS_COPY.rulesetsLabel} style={{ gap: spacing.md }}>
            {data.rulesets.map((ruleset) => (
              <ServerRulesetRow key={ruleset.slug} ruleset={ruleset} />
            ))}
          </View>
        </>
      )}
      <CheckedLine checkedAt={data.checked_at} region={region} />
    </View>
  );
}
