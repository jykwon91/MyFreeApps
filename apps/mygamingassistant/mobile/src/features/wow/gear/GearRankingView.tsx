import { GEAR_COPY } from "@mygamingassistant/api-client/wow/data/gear/gearCopy";
import { gearHeading } from "@mygamingassistant/api-client/wow/gear/gearHeading";
import type { GearPageRanking } from "@mygamingassistant/api-client/wow/types/gearPageRanking";
import type { GearDataState } from "@mygamingassistant/api-client/wow/types/gearDataState";
import type { GearSettings } from "@mygamingassistant/api-client/wow/types/gearSettings";
import { SectionError, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GEAR_MESSAGES, GEAR_TEST_IDS } from "../../../constants/wowGear";
import PlainNote from "../shared/PlainNote";
import GearFootnotes from "./GearFootnotes";
import GearSlotCard from "./GearSlotCard";
import GearSlotsSkeleton from "./GearSlotsSkeleton";

interface GearRankingViewProps {
  settings: GearSettings;
  state: GearDataState;
  page: GearPageRanking;
}

/** The chosen table: a skeleton while the items load, the way to try again if they don't, then every slot's top items and the notes under them. */
export default function GearRankingView({ settings, state, page }: GearRankingViewProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { ranking, level, leveling } = page;
  if (state.status === "error") {
    return (
      <SectionError
        isRetrying={state.retrying}
        message={GEAR_COPY.itemsLoadError}
        onRetry={state.retry}
        retryLabel={GEAR_MESSAGES.retry}
        retryingLabel={GEAR_MESSAGES.retrying}
      />
    );
  }
  if (state.status === "loading") return <GearSlotsSkeleton classId={settings.classId} hasHeading label={GEAR_MESSAGES.loadingGear} />;
  if (level === null || !ranking) return <PlainNote testID={GEAR_TEST_IDS.empty} text={GEAR_COPY.enterLevel} />;
  return (
    <View style={{ gap: spacing.md }} testID={GEAR_TEST_IDS.results}>
      <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }} testID={GEAR_TEST_IDS.heading}>
        {gearHeading(settings, level, leveling)}
      </Text>
      {ranking.slots.map((slot) => (
        <GearSlotCard key={slot.group.id} result={slot} />
      ))}
      <GearFootnotes clientBuild={state.gear.clientBuild} leveling={leveling} levelingWeights unknownLevelCount={ranking.unknownLevelCount} />
    </View>
  );
}
