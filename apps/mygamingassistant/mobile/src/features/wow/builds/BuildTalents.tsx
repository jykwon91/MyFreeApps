import { BUILDS_COPY } from "@mygamingassistant/api-client/wow/data/builds/buildsCopy";
import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { useBuildTalents } from "@mygamingassistant/api-client/wow/hooks/useBuildTalents";
import type { PlaystyleId } from "@mygamingassistant/api-client/wow/types/builds/playstyleId";
import { SectionError, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { BUILDS_MESSAGES, BUILDS_TEST_IDS } from "../../../constants/wowBuilds";
import NoTalentBuild from "./NoTalentBuild";
import TalentPlanCard from "./TalentPlanCard";
import TalentPlanSkeleton from "./TalentPlanSkeleton";

interface BuildTalentsProps {
  classId: WowClassId;
  playstyle: PlaystyleId;
  level: number | null;
}

/** The talents that go with the playstyle. */
export default function BuildTalents({ classId, playstyle, level }: BuildTalentsProps) {
  const { colors, spacing, fontSize } = useTheme();
  const state = useBuildTalents(classId, playstyle);

  function body() {
    switch (state.status) {
      case "none":
        return <NoTalentBuild classId={classId} playstyle={playstyle} />;
      case "loading":
        return <TalentPlanSkeleton />;
      case "error":
        return (
          <SectionError
            isRetrying={state.retrying}
            message={BUILDS_COPY.talentsLoadError}
            onRetry={state.retry}
            retryLabel={BUILDS_MESSAGES.retry}
            retryingLabel={BUILDS_MESSAGES.retrying}
          />
        );
      case "ready":
        return <TalentPlanCard classId={classId} level={level} plan={state.plan} preset={state.preset} />;
    }
  }

  return (
    <View style={{ gap: spacing.md }} testID={BUILDS_TEST_IDS.talents}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
        {BUILDS_COPY.talentsHeading}
      </Text>
      {body()}
    </View>
  );
}
