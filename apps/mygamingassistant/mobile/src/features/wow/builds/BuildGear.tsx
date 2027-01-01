import { BUILDS_COPY } from "@mygamingassistant/api-client/wow/data/builds/buildsCopy";
import { useBuildRanking } from "@mygamingassistant/api-client/wow/hooks/useBuildRanking";
import type { SearchStat } from "@mygamingassistant/api-client/wow/lib/builds/statSearchWeights";
import type { PlaystyleId } from "@mygamingassistant/api-client/wow/types/builds/playstyleId";
import type { GearDataState } from "@mygamingassistant/api-client/wow/types/gearDataState";
import type { GearSettings } from "@mygamingassistant/api-client/wow/types/gearSettings";
import { SectionError, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { BUILDS_MESSAGES, BUILDS_TEST_IDS } from "../../../constants/wowBuilds";
import GearFootnotes from "../gear/GearFootnotes";
import GearSlotCard from "../gear/GearSlotCard";
import GearSlotsSkeleton from "../gear/GearSlotsSkeleton";
import PlainNote from "../shared/PlainNote";
import BuildPickExtra from "./BuildPickExtra";
import BuildPlaces from "./BuildPlaces";

interface BuildGearProps {
  settings: GearSettings;
  state: GearDataState;
  playstyle: PlaystyleId;
  stat: SearchStat;
}

/** The playstyle's gear: where to go for it, then every slot's list. */
export default function BuildGear({ settings, state, playstyle, stat }: BuildGearProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { level } = settings;
  const { ranking, choices, seeker, leveling } = useBuildRanking(settings, state, playstyle, stat);

  if (level === null || !seeker) return <PlainNote testID={BUILDS_TEST_IDS.empty} text={BUILDS_COPY.enterLevel} />;
  if (state.status === "error") {
    return (
      <SectionError
        isRetrying={state.retrying}
        message={BUILDS_COPY.itemsLoadError}
        onRetry={state.retry}
        retryLabel={BUILDS_MESSAGES.retry}
        retryingLabel={BUILDS_MESSAGES.retrying}
      />
    );
  }
  if (!ranking || state.status !== "ready") return <GearSlotsSkeleton classId={settings.classId} label={BUILDS_MESSAGES.loadingGear} />;
  if (!ranking.slots.some((slot) => slot.top.length > 0 || slot.nextUpgrade || slot.unknownEpics.length > 0)) {
    return <PlainNote testID={BUILDS_TEST_IDS.empty} text={BUILDS_COPY.noItems} />;
  }
  return (
    <View style={{ gap: spacing.xl }} testID={BUILDS_TEST_IDS.gear}>
      {choices.length > 0 ? <BuildPlaces seeker={seeker} slots={choices} /> : null}
      <View style={{ gap: spacing.md }}>
        <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
          {BUILDS_COPY.gearBySlotHeading}
        </Text>
        {ranking.slots.map((slot) => (
          <GearSlotCard itemExtra={(ranked) => <BuildPickExtra faction={settings.faction} item={ranked.item} level={level} />} key={slot.group.id} result={slot} />
        ))}
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{BUILDS_COPY.suffixNote}</Text>
        <GearFootnotes clientBuild={state.gear.clientBuild} leveling={leveling} levelingWeights={playstyle === "spec"} unknownLevelCount={ranking.unknownLevelCount} />
      </View>
    </View>
  );
}
