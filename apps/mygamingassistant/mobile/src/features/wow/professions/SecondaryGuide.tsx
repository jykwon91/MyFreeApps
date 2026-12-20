import { COOKING_ROUTE, COOKING_STEPS } from "@mygamingassistant/api-client/wow/data/professions/cooking";
import { FISHING_ROUTE, FISHING_STEPS } from "@mygamingassistant/api-client/wow/data/professions/fishing";
import { SECONDARY_FOREVER_CHANGES } from "@mygamingassistant/api-client/wow/data/professions/foreverChanges";
import { CITY_TRAINERS, TOWN_TRAINERS } from "@mygamingassistant/api-client/wow/data/professions/trainers";
import { CLASSIC_ROUTE_TAG } from "@mygamingassistant/api-client/wow/data/provenance/provenanceTags";
import type { SecondaryProfession } from "@mygamingassistant/api-client/wow/types/secondaryProfession";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PROFESSIONS_MESSAGES, PROFESSIONS_TEST_IDS, SECONDARY_VIEWS } from "../../../constants/wowProfessions";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import SectionCard from "../shared/SectionCard";
import CityTrainerCards from "./CityTrainerCards";
import ForeverChanges from "./ForeverChanges";
import HowToSteps from "./HowToSteps";
import SecondaryRouteRow from "./SecondaryRouteRow";

interface SecondaryGuideProps {
  profession: SecondaryProfession;
  faction: PlayerFaction;
  zoneId: number | null;
}

const STEPS = { cooking: COOKING_STEPS, fishing: FISHING_STEPS } as const;
const ROUTES = { cooking: COOKING_ROUTE, fishing: FISHING_ROUTE } as const;

/** Cooking and Fishing: where to train, the route table as cards, and what Forever changed. */
export default function SecondaryGuide({ profession, faction, zoneId }: SecondaryGuideProps) {
  const { colors, spacing, fontSize } = useTheme();
  const view = SECONDARY_VIEWS[profession];
  const route = ROUTES[profession];
  const cities = CITY_TRAINERS.filter((c) => c.faction === faction).map((c) => ({ city: c.city, npc: c[profession] }));
  const mostlyUnconfirmed = route.filter((s) => s.confidence === "unconfirmed").length > route.length / 2;
  const body = { fontSize: fontSize.sm, color: colors.foreground };
  return (
    <View style={{ gap: spacing.lg }}>
      <SectionCard title={PROFESSIONS_MESSAGES.getStarted}>
        <View style={{ gap: spacing.md }} testID={PROFESSIONS_TEST_IDS.start}>
          <Text style={body}>{PROFESSIONS_MESSAGES.secondaryIntro}</Text>
          <CityTrainerCards cities={cities} towns={TOWN_TRAINERS[faction][profession]} />
          <HowToSteps steps={STEPS[profession]} />
        </View>
      </SectionCard>
      <SectionCard title={PROFESSIONS_MESSAGES.route}>
        <View style={{ gap: spacing.md }} testID={PROFESSIONS_TEST_IDS.route}>
          <Text style={body}>{view.routeIntro}</Text>
          {mostlyUnconfirmed ? (
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
              {`${PROFESSIONS_MESSAGES.mostOfRoute} `}
              <ProvenanceBadge {...CLASSIC_ROUTE_TAG} />
            </Text>
          ) : null}
          {route.map((step) => (
            <SecondaryRouteRow
              faction={faction}
              key={`${step.skill}-${step.name}`}
              materialsLabel={view.columns.materials}
              showChip={!mostlyUnconfirmed}
              sourceLabel={view.columns.source}
              step={step}
              zoneId={zoneId}
            />
          ))}
        </View>
      </SectionCard>
      <SectionCard title={PROFESSIONS_MESSAGES.forever}>
        <ForeverChanges changes={SECONDARY_FOREVER_CHANGES[profession]} />
      </SectionCard>
    </View>
  );
}
