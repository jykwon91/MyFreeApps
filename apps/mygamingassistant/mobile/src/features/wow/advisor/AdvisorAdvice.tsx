import { ADVICE_GROUPS, ADVISOR_COPY } from "@mygamingassistant/api-client/wow/data/advisor/advisorCopy";
import type { Advice } from "@mygamingassistant/api-client/wow/types/advisor/advice";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { ADVISOR_TEST_IDS } from "../../../constants/wowAdvisor";
import PlainNote from "../shared/PlainNote";
import AdviceGroupSection from "./AdviceGroupSection";

/** The flags by group, then what couldn't be checked. */
export default function AdvisorAdvice({ advice }: { advice: Advice }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <>
      {advice.flags.length === 0 ? <PlainNote testID={ADVISOR_TEST_IDS.empty} text={ADVISOR_COPY.nothingToFlag} /> : null}
      {ADVICE_GROUPS.map((group) => {
        const flags = advice.flags.filter((flag) => flag.group === group.id);
        return flags.length === 0 ? null : <AdviceGroupSection flags={flags} group={group} key={group.id} />;
      })}
      {advice.unknowns.length > 0 ? (
        <View
          style={{ gap: spacing.sm, padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
          testID={ADVISOR_TEST_IDS.unknowns}
        >
          <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
            {ADVISOR_COPY.notChecked}
          </Text>
          {advice.unknowns.map((unknown) => (
            <Text key={unknown.id} style={{ fontSize: fontSize.md, color: colors.foreground }}>
              <Text style={{ fontWeight: "600" }}>{`${unknown.title}: `}</Text>
              {unknown.reason}
            </Text>
          ))}
        </View>
      ) : null}
    </>
  );
}
