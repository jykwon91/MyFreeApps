import type { ForeverChange } from "@mygamingassistant/api-client/wow/data/professions/professionTypes";
import { foreverCheckedText, PROFESSIONS_DATA_STATUS } from "@mygamingassistant/api-client/wow/data/professions/professionsStatus";
import { confidenceProvenance } from "@mygamingassistant/api-client/wow/lib/provenance/confidenceProvenance";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PROFESSIONS_TEST_IDS } from "../../../constants/wowProfessions";
import ProvenanceBadge from "../shared/ProvenanceBadge";

/** What Forever changed for a profession; each unconfirmed change is tagged with what it rests on. */
export default function ForeverChanges({ changes }: { changes: readonly ForeverChange[] }) {
  const { colors, spacing, fontSize } = useTheme();
  const body = { fontSize: fontSize.sm, color: colors.foreground };
  return (
    <View style={{ gap: spacing.sm }} testID={PROFESSIONS_TEST_IDS.forever}>
      {changes.map((change) => {
        const tag = confidenceProvenance(change.confidence, change.basis);
        return (
          <Text key={change.text} style={body}>
            {"• "}
            {change.text} {tag ? <ProvenanceBadge {...tag} /> : null}
          </Text>
        );
      })}
      <Text style={{ ...body, color: colors.mutedForeground }}>{foreverCheckedText(PROFESSIONS_DATA_STATUS.checkedOn)}</Text>
    </View>
  );
}
