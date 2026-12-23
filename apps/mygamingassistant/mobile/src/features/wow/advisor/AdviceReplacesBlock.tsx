import { ADVISOR_COPY } from "@mygamingassistant/api-client/wow/data/advisor/advisorCopy";
import type { AdviceReplaces } from "@mygamingassistant/api-client/wow/types/advisor/adviceReplaces";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { ADVISOR_MESSAGES, ADVISOR_REF_ICON_SIZE, ADVISOR_TEST_IDS } from "../../../constants/wowAdvisor";
import { useWowToneColors } from "../../../hooks/useWowToneColors";
import ItemNameWithIcon from "../items/ItemNameWithIcon";

/** What the new item would take the place of, and the difference: each stat change says better or worse in words as well as colour. */
export default function AdviceReplacesBlock({ replaces }: { replaces: AdviceReplaces }) {
  const { colors, spacing, fontSize } = useTheme();
  const tones = useWowToneColors();
  const { slotLabel, worn, changes, warnings } = replaces;
  const body = { fontSize: fontSize.md, color: colors.foreground };
  return (
    <View style={{ gap: spacing.xs }} testID={ADVISOR_TEST_IDS.replaces}>
      <Text style={{ ...body, fontWeight: "600" }}>{ADVISOR_COPY.replaces}</Text>
      {worn ? <ItemNameWithIcon isInline itemId={worn.id} name={worn.name} size={ADVISOR_REF_ICON_SIZE} /> : <Text style={body}>{ADVISOR_COPY.replacesEmptySlot(slotLabel)}</Text>}
      {worn && changes === null ? <Text style={body}>{ADVISOR_COPY.replacesStatsUnknown}</Text> : null}
      {changes?.length === 0 && worn ? <Text style={body}>{ADVISOR_COPY.replacesSameStats}</Text> : null}
      {changes?.map((change) => (
        <Text accessibilityLabel={`${change.text}, ${change.better ? ADVISOR_MESSAGES.better : ADVISOR_MESSAGES.worse}`} key={change.text} style={{ ...body, color: change.better ? tones.success : tones.danger }}>
          {change.text}
        </Text>
      ))}
      {warnings.map((warning) => (
        <Text key={warning} style={{ ...body, color: tones.warning }}>
          {warning}
        </Text>
      ))}
    </View>
  );
}
