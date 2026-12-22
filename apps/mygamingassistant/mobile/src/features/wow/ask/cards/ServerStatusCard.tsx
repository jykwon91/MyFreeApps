import { ASK_COPY } from "@mygamingassistant/api-client/wow/data/ask/askCopy";
import { ASK_LIVE } from "@mygamingassistant/api-client/wow/data/ask/askLiveStates";
import { SERVER_STATUS_COPY } from "@mygamingassistant/api-client/wow/data/serverStatus/serverStatusCopy";
import { useNow } from "@mygamingassistant/api-client/wow/hooks/useNow";
import { regionLabel } from "@mygamingassistant/api-client/wow/lib/ask/askRegion";
import { relativeTime } from "@mygamingassistant/api-client/wow/lib/serverStatusTime";
import type { AskServerStatusCard } from "@mygamingassistant/api-client/wow/types/ask/askServerStatusCard";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { CHECKED_TICK_MS } from "../../../../constants/serverStatus";
import ServerRulesetRow from "../../serverStatus/ServerRulesetRow";
import SummaryLine from "../../serverStatus/SummaryLine";
import AskCard from "./AskCard";
import AskCardLink from "./AskCardLink";

/** Each ruleset up or down and when it was checked: or that Blizzard couldn't be reached, which isn't "down". */
export default function ServerStatusCard({ card }: { card: AskServerStatusCard }) {
  const { colors, spacing, fontSize } = useTheme();
  useNow(CHECKED_TICK_MS);
  const region = regionLabel(card.region);
  const body = { fontSize: fontSize.md, color: colors.mutedForeground };
  return (
    <AskCard heading={ASK_COPY.serverStatusHeading(region)}>
      {card.state === ASK_LIVE.error ? <Text style={body}>{SERVER_STATUS_COPY.unreachable}</Text> : null}
      {card.state === ASK_LIVE.none ? <Text style={body}>{ASK_COPY.serverStatusNone(region)}</Text> : null}
      {card.state === ASK_LIVE.ready ? (
        <>
          <SummaryLine rulesets={card.rulesets} />
          <View style={{ gap: spacing.sm }}>
            {card.rulesets.map((ruleset) => (
              <ServerRulesetRow key={ruleset.slug} ruleset={ruleset} />
            ))}
          </View>
        </>
      ) : null}
      {card.checkedAt ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{ASK_COPY.checked(relativeTime(card.checkedAt))}</Text> : null}
      <AskCardLink href={card.pageHref} label={ASK_COPY.openServerStatus} />
    </AskCard>
  );
}
