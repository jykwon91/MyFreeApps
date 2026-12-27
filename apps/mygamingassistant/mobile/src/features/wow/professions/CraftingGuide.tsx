import { CRAFTING_FEATURES } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftingFeatures";
import { CRAFTING_GUIDES } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftingGuide";
import { CRAFTING_TRAINERS } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftingTrainers";
import { useCraftingData } from "@mygamingassistant/api-client/wow/hooks/useCraftingData";
import type { CraftingProfession } from "@mygamingassistant/api-client/wow/types/crafting";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { SectionError, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PROFESSIONS_MESSAGES, PROFESSIONS_TEST_IDS } from "../../../constants/wowProfessions";
import SectionCard from "../shared/SectionCard";
import CityTrainerCards from "./CityTrainerCards";
import CraftingRoute from "./CraftingRoute";
import DisenchantOrSellSection from "./DisenchantOrSellSection";
import ForeverChanges from "./ForeverChanges";
import HowToSteps from "./HowToSteps";
import ProfessionRouteSkeleton from "./ProfessionRouteSkeleton";

interface CraftingGuideProps {
  profession: CraftingProfession;
  faction: PlayerFaction;
  zoneId: number | null;
  /** The player's level, to rank the mobs they can farm first. Null = not set. */
  level: number | null;
  /** Map percent in the player's zone; null = its middle. */
  position: { x: number; y: number } | null;
}

/** A crafting profession: train it first, the route to 300 for your skill, and what Forever changed. */
export default function CraftingGuide({ profession, faction, zoneId, level, position }: CraftingGuideProps) {
  const { colors, spacing, fontSize } = useTheme();
  const guide = CRAFTING_GUIDES[profession];
  const { worksWith } = CRAFTING_FEATURES[profession];
  const trainers = CRAFTING_TRAINERS[profession];
  const state = useCraftingData(profession);
  const body = { fontSize: fontSize.sm, color: colors.foreground };
  return (
    <View style={{ gap: spacing.lg }}>
      <SectionCard title={PROFESSIONS_MESSAGES.getStarted}>
        <View style={{ gap: spacing.md }} testID={PROFESSIONS_TEST_IDS.start}>
          <Text style={body}>{PROFESSIONS_MESSAGES.getStartedIntro(guide.label)}</Text>
          <CityTrainerCards cities={trainers.cities[faction]} towns={trainers.towns[faction]} />
          <HowToSteps steps={guide.steps} />
          {worksWith ? (
            <Text style={body}>
              <Text style={{ fontWeight: "600" }}>{PROFESSIONS_MESSAGES.worksWith(worksWith.name)}</Text>
              {worksWith.why}
            </Text>
          ) : null}
        </View>
      </SectionCard>
      {guide.lootRules ? <DisenchantOrSellSection rules={guide.lootRules} /> : null}
      {state.status === "loading" ? <ProfessionRouteSkeleton /> : null}
      {state.status === "error" ? (
        <View testID={PROFESSIONS_TEST_IDS.error}>
          <SectionError
            isRetrying={state.retrying}
            message={PROFESSIONS_MESSAGES.routeFailed(guide.label)}
            onRetry={state.retry}
            retryLabel={PROFESSIONS_MESSAGES.retry}
            retryingLabel={PROFESSIONS_MESSAGES.retrying}
          />
        </View>
      ) : null}
      {state.status === "ready" ? <CraftingRoute data={state.data} faction={faction} level={level} position={position} profession={profession} zoneId={zoneId} /> : null}
      <SectionCard title={PROFESSIONS_MESSAGES.forever}>
        <ForeverChanges changes={guide.forever} />
      </SectionCard>
    </View>
  );
}
