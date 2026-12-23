import { ADVISOR_COPY, type ADVICE_GROUPS } from "@mygamingassistant/api-client/wow/data/advisor/advisorCopy";
import type { AdviceFlag } from "@mygamingassistant/api-client/wow/types/advisor/adviceFlag";
import { LoadingButton, useAnnouncement, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import { ADVISOR_FLAGS_SHOWN, ADVISOR_MESSAGES, ADVISOR_TEST_IDS } from "../../../constants/wowAdvisor";
import AdviceFlagCard from "./AdviceFlagCard";

interface AdviceGroupSectionProps {
  group: (typeof ADVICE_GROUPS)[number];
  flags: readonly AdviceFlag[];
}

/** One group's cards, best first: a few, then the rest on request (said aloud, never when the screen opens). */
export default function AdviceGroupSection({ group, flags }: AdviceGroupSectionProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [isAll, setIsAll] = useState(false);
  const [changes, setChanges] = useState(0);
  const hidden = flags.length - ADVISOR_FLAGS_SHOWN;
  const said = isAll ? ADVISOR_MESSAGES.moreShown(hidden, group.title) : ADVISOR_MESSAGES.fewerShown(group.title);
  useAnnouncement(changes > 0 ? said : undefined, "polite", { repeatKey: changes });
  const shown = isAll ? flags : flags.slice(0, ADVISOR_FLAGS_SHOWN);
  return (
    <View style={{ gap: spacing.md }} testID={ADVISOR_TEST_IDS.group}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.xl, fontWeight: "600", color: colors.foreground }}>
        {`${group.title} (${flags.length})`}
      </Text>
      {group.note ? <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{group.note}</Text> : null}
      {shown.map((flag) => (
        <AdviceFlagCard flag={flag} key={flag.id} />
      ))}
      {hidden > 0 ? (
        <LoadingButton
          accessibilityLabel={isAll ? `${ADVISOR_COPY.showFewer}, ${group.title}` : ADVISOR_MESSAGES.showMore(hidden, group.title)}
          accessibilityState={{ expanded: isAll }}
          onPress={() => {
            setIsAll(!isAll);
            setChanges(changes + 1);
          }}
          variant="secondary"
        >
          {isAll ? ADVISOR_COPY.showFewer : ADVISOR_COPY.showMore(hidden)}
        </LoadingButton>
      ) : null}
    </View>
  );
}
