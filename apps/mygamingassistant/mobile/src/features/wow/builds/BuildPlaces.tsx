import { BUILDS_COPY } from "@mygamingassistant/api-client/wow/data/builds/buildsCopy";
import { useItemPlaces } from "@mygamingassistant/api-client/wow/hooks/useItemPlaces";
import { groupPlaces } from "@mygamingassistant/api-client/wow/lib/builds/groupPlaces";
import type { PlaceSeeker } from "@mygamingassistant/api-client/wow/types/builds/placeSeeker";
import type { SlotChoices } from "@mygamingassistant/api-client/wow/types/builds/slotChoices";
import { SectionError, useTheme } from "@platform/mobile";
import { useMemo } from "react";
import { Text, View } from "react-native";
import { BUILDS_MESSAGES, BUILDS_TEST_IDS } from "../../../constants/wowBuilds";
import PlaceGroupCard from "./PlaceGroupCard";
import PlacesSkeleton from "./PlacesSkeleton";

interface BuildPlacesProps {
  slots: readonly SlotChoices[];
  seeker: PlaceSeeker;
}

/** The best items you can get, grouped by where you get them, so one trip covers several. */
export default function BuildPlaces({ slots, seeker }: BuildPlacesProps) {
  const { colors, spacing, fontSize } = useTheme();
  const state = useItemPlaces(slots, seeker);
  const groups = useMemo(() => (state.status === "ready" ? groupPlaces(state.picks) : []), [state]);
  return (
    <View style={{ gap: spacing.md }} testID={BUILDS_TEST_IDS.places}>
      <View style={{ gap: spacing.xs }}>
        <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
          {BUILDS_COPY.whereToGoHeading}
        </Text>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{BUILDS_COPY.whereToGoIntro}</Text>
      </View>
      {state.status === "loading" ? <PlacesSkeleton /> : null}
      {state.status === "error" ? (
        <SectionError
          isRetrying={state.retrying}
          message={BUILDS_COPY.whereToGoLoadError}
          onRetry={state.retry}
          retryLabel={BUILDS_MESSAGES.retry}
          retryingLabel={BUILDS_MESSAGES.retrying}
        />
      ) : null}
      {state.status === "ready" ? groups.map((group) => <PlaceGroupCard group={group} key={`${group.kind}:${group.place}`} />) : null}
    </View>
  );
}
