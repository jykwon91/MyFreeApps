import { LEGACY_COPY } from "@mygamingassistant/api-client/wow/data/legacy/legacyCopy";
import { categoryTicks, challengeCountText } from "@mygamingassistant/api-client/wow/lib/legacy/legacyChallengeCounts";
import type { LegacyCategory } from "@mygamingassistant/api-client/wow/types/legacy/legacyCategory";
import type { LegacyChallenge } from "@mygamingassistant/api-client/wow/types/legacy/legacyChallenge";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { LEGACY_MESSAGES, LEGACY_TEST_IDS } from "../../../constants/wowLegacy";
import ClearTicksButton from "../checklists/ClearTicksButton";
import FoldingSection from "../shared/FoldingSection";
import LegacyChallengeRow from "./LegacyChallengeRow";

interface LegacyChallengesProps {
  categories: readonly LegacyCategory[];
  checked: ReadonlySet<string>;
  doneCount: number;
  total: number;
  onToggle: (challenge: LegacyChallenge) => void;
  onClear: () => void;
}

/** Every challenge that earns points, a folding section per category with its count, and Clear ticks once any is ticked. */
export default function LegacyChallenges({ categories, checked, doneCount, total, onToggle, onClear }: LegacyChallengesProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.md }} testID={LEGACY_TEST_IDS.challenges}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
        {LEGACY_MESSAGES.challengesHeading}
      </Text>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
        {LEGACY_MESSAGES.challengesIntro(challengeCountText(doneCount, total))}
      </Text>
      {doneCount > 0 ? <ClearTicksButton label={LEGACY_COPY.challenges.clear} onPress={onClear} /> : null}
      {categories.map((category) => {
        const summary = challengeCountText(...categoryTicks(category, checked));
        return (
          <FoldingSection
            actionLabel={LEGACY_MESSAGES.categoryAction(category.name, summary)}
            key={category.name}
            summary={summary}
            testID={LEGACY_TEST_IDS.category}
            title={category.name}
          >
            {category.groups.map((group) => (
              <View key={group.name ?? category.name} style={{ gap: spacing.sm }}>
                {group.name ? (
                  <Text style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.mutedForeground }}>{group.name}</Text>
                ) : null}
                {group.challenges.map((challenge) => (
                  <LegacyChallengeRow challenge={challenge} isDone={checked.has(challenge.id)} key={challenge.id} onToggle={onToggle} />
                ))}
              </View>
            ))}
          </FoldingSection>
        );
      })}
    </View>
  );
}
