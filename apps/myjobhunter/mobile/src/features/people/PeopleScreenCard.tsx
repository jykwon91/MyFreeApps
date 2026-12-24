import { FOLLOW_UP_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/followUpMessages";
import { formatPersonRole } from "@myjobhunter/api-client/utils/formatPersonRole";
import { formatShortDate } from "@myjobhunter/api-client/utils/formatShortDate";
import { personDisplayName } from "@myjobhunter/api-client/utils/personDisplayName";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { PHONE_PEOPLE_MESSAGES } from "../../constants/people";
import type { PersonOutreachProps } from "../../types/PersonOutreachProps";
import FirstDegreeBadge from "./FirstDegreeBadge";
import PersonCompanyLink from "./PersonCompanyLink";
import PersonCardFrame from "./PersonCardFrame";
import PersonContactLinks from "./PersonContactLinks";
import PersonOutreach from "./PersonOutreach";

/** One person on the People screen: who, where, how to reach them, and where outreach stands. */
export default function PeopleScreenCard({ person }: PersonOutreachProps) {
  const { colors, fontSize } = useTheme();
  const role = formatPersonRole(person.role);
  // A person whose status was never changed has no date to show, and says nothing rather than a line on every card.
  const details = [role, person.status_changed_at ? MESSAGES.lastChange(formatShortDate(person.status_changed_at)) : null].filter(Boolean).join(PHONE_PEOPLE_MESSAGES.detailsSeparator);
  return (
    <PersonCardFrame testID={`people-row-${person.id}`}>
      <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{personDisplayName(person)}</Text>
      <PersonCompanyLink companyId={person.company_id} companyName={person.company_name} />
      <FirstDegreeBadge isFirstDegree={person.is_first_degree} />
      {details ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{details}</Text> : null}
      <PersonContactLinks person={person} />
      <PersonOutreach person={person} />
    </PersonCardFrame>
  );
}
