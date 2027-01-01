import { CRAFT_PROFIT_COPY, CRAFT_ROUTE_BADGE_LABEL, CRAFT_ROUTE_MODE_OPTIONS } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftRouteModeOptions";
import { MIN_PRODUCT_LISTINGS } from "@mygamingassistant/api-client/wow/data/auctionHouse/reagentDemandRules";
import { routeBasisText, routeTotalText } from "@mygamingassistant/api-client/wow/lib/professions/routeCostText";
import { CRAFT_ROUTE_MODE, type CraftRouteMode } from "@mygamingassistant/api-client/wow/types/craftRouteMode";
import type { PricedRouteResult } from "@mygamingassistant/api-client/wow/types/pricedRouteResult";
import { SEGMENT_ROLE, SegmentedControl, useAnnouncement, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PROFESSIONS_MESSAGES, PROFESSIONS_TEST_IDS } from "../../../constants/wowProfessions";

interface CraftCostHeaderProps {
  route: Pick<PricedRouteResult, "shown" | "hasCosts" | "canProfit" | "total" | "reach" | "unknown" | "stopsAtChoice" | "autoPriced" | "materials" | "overridden">;
  /** The route asked for: Most profit can fall back to Cheapest while there is nothing to sell yet. */
  mode: CraftRouteMode;
  onMode: (mode: CraftRouteMode) => void;
}

/** Which route is showing, the choice of route, and what it should cost (or net) from your skill. */
export default function CraftCostHeader({ route, mode, onMode }: CraftCostHeaderProps) {
  const { colors, spacing, fontSize } = useTheme();
  const isProfit = route.shown === CRAFT_ROUTE_MODE.profit;
  const total = route.hasCosts ? routeTotalText(route.total, route.reach, route.unknown, route.stopsAtChoice, isProfit) : undefined;
  // A live region is read on Android only; this reads on both.
  useAnnouncement(total);
  const options = route.canProfit ? CRAFT_ROUTE_MODE_OPTIONS : CRAFT_ROUTE_MODE_OPTIONS.filter((option) => option.id !== CRAFT_ROUTE_MODE.profit);
  return (
    <View style={{ gap: spacing.xs }} testID={PROFESSIONS_TEST_IDS.cost}>
      <Text style={{ fontSize: fontSize.sm, fontWeight: "600", color: route.shown === CRAFT_ROUTE_MODE.default ? colors.mutedForeground : colors.foreground }}>
        {CRAFT_ROUTE_BADGE_LABEL[route.shown]}
      </Text>
      {route.hasCosts ? (
        <>
          <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>{total}</Text>
          <View testID={PROFESSIONS_TEST_IDS.modes}>
            <SegmentedControl
              accessibilityLabel={PROFESSIONS_MESSAGES.routeChoice}
              onChange={onMode}
              role={SEGMENT_ROLE.radio}
              segments={options.map((option) => ({ value: option.id, label: option.label }))}
              value={mode}
            />
          </View>
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{routeBasisText(route.autoPriced, route.materials, route.overridden)}</Text>
        </>
      ) : null}
      {isProfit ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{CRAFT_PROFIT_COPY.rule(MIN_PRODUCT_LISTINGS)}</Text> : null}
    </View>
  );
}
