import { FOLLOW_UP_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/followUpMessages";
import { formatPersonRole } from "@myjobhunter/api-client/utils/formatPersonRole";
import { formatShortDate } from "@myjobhunter/api-client/utils/formatShortDate";
import { personDisplayName } from "@myjobhunter/api-client/utils/personDisplayName";
import { LoadingButton, useTheme } from "@platform/mobile";
import { router } from "expo-router";
import { Text, View } from "react-native";
import type { PersonOutreachProps } from "../../types/PersonOutreachProps";
import PersonOutreach from "./PersonOutreach";

/** One person on the People screen: who, where, how they're related, and where outreach stands. */
export default function PeopleScreenCard({ person }: PersonOutreachProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const role = formatPersonRole(person.role);
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View
      style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.card }}
      testID={`people-row-${person.id}`}
    >
      <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{personDisplayName(person)}</Text>
      {role ? <Text style={muted}>{role}</Text> : null}
      <Text style={muted}>
        {person.status_changed_at ? MESSAGES.lastChange(formatShortDate(person.status_changed_at)) : MESSAGES.neverChanged}
      </Text>
      <View style={{ flexDirection: "row" }}>
        <LoadingButton onPress={() => router.push(`/companies/${person.company_id}`)} variant="ghost">
          {person.company_name}
        </LoadingButton>
      </View>
      <PersonOutreach person={person} />
    </View>
  );
}
