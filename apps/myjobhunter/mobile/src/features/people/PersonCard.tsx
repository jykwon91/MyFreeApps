import { PERSON_MESSAGES } from "@myjobhunter/api-client/constants/personMessages";
import { useDeletePersonMutation } from "@myjobhunter/api-client/store/peopleApi";
import { formatPersonRole } from "@myjobhunter/api-client/utils/formatPersonRole";
import { personDisplayName } from "@myjobhunter/api-client/utils/personDisplayName";
import { Chip, ClampedText, LoadingButton, useConfirmedRemoval, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PHONE_PEOPLE_MESSAGES as MESSAGES } from "../../constants/people";
import type { PersonCardProps } from "../../types/PersonCardProps";
import FirstDegreeBadge from "./FirstDegreeBadge";
import PersonCardFrame from "./PersonCardFrame";
import PersonContactLinks from "./PersonContactLinks";
import PersonOutreach from "./PersonOutreach";

/** Who they are, their relationship, why them, how to reach them, Edit and Remove. Only http, https and plain-address mailto links open. */
export default function PersonCard({ person, onEdit }: PersonCardProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [deletePerson] = useDeletePersonMutation();
  const name = personDisplayName(person);
  const role = formatPersonRole(person.role);
  // Once they're gone (deleted, or a 404), they leave the cached list, so the card drops off even if the reload fails.
  const { isRemoving, confirmRemove } = useConfirmedRemoval(
    () => deletePerson({ id: person.id, companyId: person.company_id }).unwrap(),
    {
      removeTitle: PERSON_MESSAGES.removeTitle,
      removeBody: PERSON_MESSAGES.removeBody(name),
      remove: PERSON_MESSAGES.remove,
      keep: MESSAGES.keep,
      removed: MESSAGES.removed,
      couldntRemove: MESSAGES.couldntRemove,
    },
  );

  return (
    <PersonCardFrame testID={`person-${person.id}`}>
      <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{name}</Text>
      {person.title ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{person.title}</Text> : null}
      <FirstDegreeBadge isFirstDegree={person.is_first_degree} />
      {role ? (
        <View style={{ flexDirection: "row" }}>
          <Chip label={role} />
        </View>
      ) : null}
      <PersonOutreach isLocked={isRemoving} person={person} />
      {person.notes ? (
        <ClampedText numberOfLines={2} style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
          {person.notes}
        </ClampedText>
      ) : null}
      <PersonContactLinks person={person} />
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <LoadingButton accessibilityLabel={PERSON_MESSAGES.editLabel(name)} disabled={isRemoving} onPress={() => onEdit(person)} variant="ghost">
          {PERSON_MESSAGES.edit}
        </LoadingButton>
        <LoadingButton
          accessibilityLabel={PERSON_MESSAGES.removeLabel(name)}
          isLoading={isRemoving}
          loadingText={PERSON_MESSAGES.removing}
          onPress={confirmRemove}
          variant="ghost"
        >
          {PERSON_MESSAGES.remove}
        </LoadingButton>
      </View>
    </PersonCardFrame>
  );
}
