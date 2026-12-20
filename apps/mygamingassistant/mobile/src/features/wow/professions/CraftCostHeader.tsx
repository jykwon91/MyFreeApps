import { CRAFT_ROUTE_BADGE_LABEL } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftRouteModeOptions";
import { routeBasisText, routeTotalText } from "@mygamingassistant/api-client/wow/lib/professions/routeCostText";
import { CRAFT_ROUTE_MODE } from "@mygamingassistant/api-client/wow/types/craftRouteMode";
import type { PricedRouteResult } from "@mygamingassistant/api-client/wow/types/pricedRouteResult";
import { useAnnouncement, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PROFESSIONS_TEST_IDS } from "../../../constants/wowProfessions";

/** Which route is showing (the cheapest at today's auction prices, or the default while there are none) and what it should cost from your skill. */
export default function CraftCostHeader({ route }: { route: Pick<PricedRouteResult, "shown" | "hasCosts" | "total" | "reach" | "unknown" | "stopsAtChoice" | "autoPriced" | "materials" | "overridden"> }) {
  const { colors, spacing, fontSize } = useTheme();
  const total = route.hasCosts ? routeTotalText(route.total, route.reach, route.unknown, route.stopsAtChoice, false) : undefined;
  // A live region is read on Android only; this reads on both.
  useAnnouncement(total);
  return (
    <View style={{ gap: spacing.xs }} testID={PROFESSIONS_TEST_IDS.cost}>
      <Text style={{ fontSize: fontSize.sm, fontWeight: "600", color: route.shown === CRAFT_ROUTE_MODE.default ? colors.mutedForeground : colors.foreground }}>
        {CRAFT_ROUTE_BADGE_LABEL[route.shown]}
      </Text>
      {route.hasCosts ? (
        <>
          <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>{total}</Text>
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{routeBasisText(route.autoPriced, route.materials, route.overridden)}</Text>
        </>
      ) : null}
    </View>
  );
}
