import { SUGGEST_UI } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestUiCopy";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import BulletLine from "../shared/BulletLine";

interface StoryCriteriaListProps {
  criteria: readonly string[];
  followUps: readonly string[];
}

/** "What done looks like" — the acceptance criteria — and any follow-up ideas. */
export default function StoryCriteriaList({ criteria, followUps }: StoryCriteriaListProps) {
  const { colors, spacing, fontSize } = useTheme();
  const groups = [
    { heading: SUGGEST_UI.criteriaHeading, lines: criteria },
    { heading: SUGGEST_UI.followUpsHeading, lines: followUps },
  ].filter((group) => group.lines.length > 0);
  return (
    <View style={{ gap: spacing.sm }}>
      {groups.map(({ heading, lines }) => (
        <View key={heading} style={{ gap: spacing.xs }}>
          <Text accessibilityRole="header" style={{ fontSize: fontSize.sm, fontWeight: "500", color: colors.foreground }}>
            {heading}
          </Text>
          {lines.map((line, index) => (
            <BulletLine isMuted key={`${index}-${line}`} size="sm" text={line} />
          ))}
        </View>
      ))}
    </View>
  );
}
