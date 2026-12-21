import { PRE_BIS_COPY } from "@mygamingassistant/api-client/wow/data/preBis/preBisCopy";
import { PRE_BIS_PROOF } from "@mygamingassistant/api-client/wow/data/preBis/preBisProofTags";
import type { PreBisItinerary } from "@mygamingassistant/api-client/wow/types/preBis/preBisItinerary";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PRE_BIS_TEST_IDS } from "../../../constants/wowPreBis";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import PreBisFact from "./PreBisFact";
import PreBisPlace from "./PreBisPlace";

interface PreBisRouteSectionProps {
  route: readonly PreBisItinerary[];
  start: string;
  isWarlock: boolean;
}

/** Where to go, in order. Each place links to directions on the World Map once the app has it. */
export default function PreBisRouteSection({ route, start, isWarlock }: PreBisRouteSectionProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const body = { fontSize: fontSize.md, color: colors.foreground };
  return (
    <View style={{ gap: spacing.md }}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
        {PRE_BIS_COPY.sections.route.heading}
      </Text>
      <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{PRE_BIS_COPY.routeIntro(start)}</Text>
      {isWarlock ? <PreBisFact tags={[PRE_BIS_PROOF.ritual]} text={PRE_BIS_COPY.ritual} /> : null}
      {route.map((leg, legIndex) => (
        <View key={leg.title} style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={PRE_BIS_TEST_IDS.leg}>
          <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
            {`${legIndex + 1}. ${leg.title}`}
          </Text>
          {leg.stops.map((stop, index) => (
            <View key={stop.key} style={{ gap: spacing.xs }}>
              {stop.crossesSea ? <Text style={{ ...body, fontWeight: "600" }}>{PRE_BIS_COPY.crossSea}</Text> : null}
              <Text style={body}>{`${index + 1}. ${stop.label}`}</Text>
              <PreBisPlace spot={stop.spot} />
              <View style={{ alignSelf: "flex-start" }}>
                <ProvenanceBadge {...PRE_BIS_PROOF.route} />
              </View>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}
