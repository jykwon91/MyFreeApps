import { BUILDS_COPY } from "@mygamingassistant/api-client/wow/data/builds/buildsCopy";
import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { nextTalentPoints } from "@mygamingassistant/api-client/wow/lib/builds/nextTalentPoints";
import { talentPlanLink } from "@mygamingassistant/api-client/wow/lib/builds/talentPlanLink";
import type { TalentBuildPreset } from "@mygamingassistant/api-client/wow/types/builds/talentBuildPreset";
import type { TalentPlan } from "@mygamingassistant/api-client/wow/types/builds/talentPlan";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import { BUILDS_TEST_IDS } from "../../../constants/wowBuilds";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";
import TalentPointLine from "./TalentPointLine";

interface TalentPlanCardProps {
  classId: WowClassId;
  preset: TalentBuildPreset;
  plan: TalentPlan;
  level: number | null;
}

/** A suggested build: the next points at your level, the whole order, and a link into the calculator. */
export default function TalentPlanCard({ classId, preset, plan, level }: TalentPlanCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const [isWholeOpen, setIsWholeOpen] = useState(false);
  const next = nextTalentPoints(plan.points, level);
  return (
    <View style={{ gap: spacing.md, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={BUILDS_TEST_IDS.talentPlan}>
      <View style={{ gap: spacing.xs }}>
        <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
          {preset.title}
        </Text>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{BUILDS_COPY.suggestionNote}</Text>
        <ProvenanceBadge provenance={PROVENANCE.unconfirmed} />
        <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{preset.note}</Text>
      </View>
      {next.length > 0 ? (
        <View style={{ gap: spacing.xs }} testID={BUILDS_TEST_IDS.nextPoints}>
          <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "500", color: colors.foreground }}>
            {level === null ? BUILDS_COPY.firstPoints : BUILDS_COPY.nextPoints(next[0].level)}
          </Text>
          {next.map((point) => (
            <TalentPointLine key={point.level} point={point} />
          ))}
        </View>
      ) : null}
      <View>
        <TextLink isExpanded={isWholeOpen} label={BUILDS_COPY.wholeBuild} onPress={() => setIsWholeOpen(!isWholeOpen)} />
        {isWholeOpen ? (
          <View style={{ gap: spacing.xs }}>
            {plan.points.map((point) => (
              <TalentPointLine key={point.level} point={point} />
            ))}
          </View>
        ) : null}
      </View>
      <WowLink href={talentPlanLink(classId, plan)}>{(open) => <TextLink label={BUILDS_COPY.openInCalculator} onPress={open} />}</WowLink>
    </View>
  );
}
