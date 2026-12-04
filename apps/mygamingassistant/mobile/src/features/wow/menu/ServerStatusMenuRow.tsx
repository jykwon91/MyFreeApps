import { useGetServerStatusQuery } from "@mygamingassistant/api-client/wow/api/wowServerStatusApi";
import { wowRegionLabel } from "@mygamingassistant/api-client/wow/data/wowRegions";
import { useWowRegion } from "@mygamingassistant/api-client/wow/hooks/useWowRegion";
import type { GameFeature } from "@mygamingassistant/api-client/types/gameFeature";
import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { STATUS_FRESH_SECONDS } from "../../../constants/serverStatus";
import { WOW_MENU_MESSAGES, WOW_MENU_SKELETON_WIDTH } from "../../../constants/wowMenu";
import { serverStatusMenuLine } from "../../../utils/serverStatusMenuLine";
import WowMenuRow from "./WowMenuRow";

/** The Server status row says how the servers are now, for the saved region. It shares the status screen's answer and never polls. */
export default function ServerStatusMenuRow({ feature }: { feature: GameFeature }) {
  const { fontSize } = useTheme();
  const [region] = useWowRegion();
  // currentData: never the last region's answer under the new region's name.
  const { currentData, isError } = useGetServerStatusQuery(region, { refetchOnFocus: true, refetchOnMountOrArgChange: STATUS_FRESH_SECONDS });

  if (currentData) return <WowMenuRow feature={feature} line={serverStatusMenuLine(currentData.rulesets, wowRegionLabel(region))} />;
  if (isError) return <WowMenuRow feature={feature} line={WOW_MENU_MESSAGES.statusFailed} />;
  return (
    <WowMenuRow
      feature={feature}
      linePlaceholder={
        <LoadingRegion label={WOW_MENU_MESSAGES.loading}>
          <Skeleton height={fontSize.sm} width={WOW_MENU_SKELETON_WIDTH} />
        </LoadingRegion>
      }
    />
  );
}
