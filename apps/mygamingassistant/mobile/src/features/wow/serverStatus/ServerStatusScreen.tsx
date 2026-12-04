import {
  SERVER_STATUS_HISTORY_POLLING,
  SERVER_STATUS_POLLING,
  useGetServerStatusHistoryQuery,
  useGetServerStatusQuery,
} from "@mygamingassistant/api-client/wow/api/wowServerStatusApi";
import { useWowRegion } from "@mygamingassistant/api-client/wow/hooks/useWowRegion";
import { KeyboardAwareScroll, useRefresh, useTheme } from "@platform/mobile";
import { SERVER_STATUS_MESSAGES, STATUS_FRESH_SECONDS } from "../../../constants/serverStatus";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { usePollingWhileFocused } from "../../../hooks/usePollingWhileFocused";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import WowScreenFooter from "../shared/WowScreenFooter";
import LiveStatusBody from "./LiveStatusBody";
import LoginHelpSection from "./LoginHelpSection";
import RegionRow from "./RegionRow";
import SectionCard from "../shared/SectionCard";
import UptimeHistorySection from "./UptimeHistorySection";

/** The website's /wow-forever/server-status page: live status, help with login errors and the uptime history. */
export default function ServerStatusScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const { colors, spacing } = useTheme();
  const [region, setRegion] = useWowRegion();
  const live = useGetServerStatusQuery(region, {
    ...usePollingWhileFocused(SERVER_STATUS_POLLING.pollingInterval),
    refetchOnFocus: true,
    refetchOnMountOrArgChange: STATUS_FRESH_SECONDS,
  });
  const history = useGetServerStatusHistoryQuery(region, {
    ...usePollingWhileFocused(SERVER_STATUS_HISTORY_POLLING.pollingInterval),
    refetchOnFocus: true,
    refetchOnMountOrArgChange: STATUS_FRESH_SECONDS,
  });
  const { refreshControl } = useRefresh(() => Promise.all([live.refetch(), history.refetch()]), [live.error, history.error]);

  return (
    <KeyboardAwareScroll
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }}
      refreshControl={refreshControl}
      style={{ backgroundColor: colors.background }}
      testID="server-status"
    >
      <SectionCard title={SERVER_STATUS_MESSAGES.liveHeading}>
        <RegionRow onChange={setRegion} region={region} />
        {/* currentData: never the last region's answer under the new region's name. */}
        <LiveStatusBody data={live.currentData} isError={live.isError} onRetry={live.refetch} region={region} />
      </SectionCard>
      <LoginHelpSection />
      <UptimeHistorySection data={history.currentData} isError={history.isError} onRetry={history.refetch} />
      <WowScreenFooter />
    </KeyboardAwareScroll>
  );
}
