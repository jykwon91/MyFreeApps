import { FOLLOW_UP_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/followUpMessages";
import { useUpdatePersonMutation } from "@myjobhunter/api-client/store/peopleApi";
import { formatCalendarDate } from "@myjobhunter/api-client/utils/formatCalendarDate";
import { formatPersonStatus } from "@myjobhunter/api-client/utils/formatPersonStatus";
import { isPersonStatus } from "@myjobhunter/api-client/utils/isPersonStatus";
import { personDisplayName } from "@myjobhunter/api-client/utils/personDisplayName";
import { personStatusTone } from "@myjobhunter/api-client/utils/personStatusTone";
import { showsFollowUp } from "@myjobhunter/api-client/utils/showsFollowUp";
import { statusChangedMessage } from "@myjobhunter/api-client/utils/statusChangedMessage";
import { Chip, MIN_TOUCH_TARGET, OptionSheet, useTheme, useToast } from "@platform/mobile";
import { useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { PHONE_PEOPLE_MESSAGES } from "../../constants/people";
import { PERSON_STATUS_CHOICES } from "../../constants/personStatusChoices";
import { writeFailure } from "../../lib/writeFailure";
import type { PersonOutreachProps } from "../../types/PersonOutreachProps";
import FollowUpSheet from "./FollowUpSheet";

/** Where outreach to one person stands, and when to follow up: each a tap to change. "Due" shows in red once the day arrives. */
export default function PersonOutreach({ person }: PersonOutreachProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { showToast } = useToast();
  const [updatePerson, { isLoading }] = useUpdatePersonMutation();
  const [isChoosing, setIsChoosing] = useState(false);
  const [isScheduling, setIsScheduling] = useState(false);
  const name = personDisplayName(person);
  const status = formatPersonStatus(person.status);
  const day = person.next_follow_up_on === null ? null : formatCalendarDate(person.next_follow_up_on);
  const dayColor = person.follow_up_due ? colors.destructive : colors.mutedForeground;

  async function choose(next: string): Promise<void> {
    setIsChoosing(false);
    if (!isPersonStatus(next) || next === person.status) return;
    try {
      showToast(statusChangedMessage(await updatePerson({ id: person.id, patch: { status: next } }).unwrap()));
    } catch (error) {
      const message = writeFailure(error, MESSAGES.statusFailed, PHONE_PEOPLE_MESSAGES.gonePerson);
      if (message) showToast(message, "error");
    }
  }

  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.md }}>
      <Pressable
        accessibilityLabel={MESSAGES.statusLabel(status, name)}
        accessibilityRole="button"
        accessibilityState={{ busy: isLoading, disabled: isLoading }}
        disabled={isLoading}
        onPress={() => setIsChoosing(true)}
        style={{ minHeight: MIN_TOUCH_TARGET, minWidth: MIN_TOUCH_TARGET, flexDirection: "row", alignItems: "center", gap: spacing.xs }}
      >
        {isLoading ? (
          <>
            <ActivityIndicator color={colors.primary} size="small" testID="status-saving" />
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{MESSAGES.saving}</Text>
          </>
        ) : (
          <Chip label={status} tone={personStatusTone(person.status)} />
        )}
      </Pressable>
      {showsFollowUp(person) ? (
        <Pressable
          accessibilityLabel={MESSAGES.followUpLabel(name, day ?? MESSAGES.notSet)}
          accessibilityRole="button"
          accessibilityValue={person.follow_up_due ? { text: MESSAGES.due } : undefined}
          onPress={() => setIsScheduling(true)}
          style={{ minHeight: MIN_TOUCH_TARGET, flexDirection: "row", alignItems: "center", gap: spacing.xs }}
        >
          {person.follow_up_due ? <Text style={{ fontSize: fontSize.sm, fontWeight: "700", color: dayColor }}>{MESSAGES.due}</Text> : null}
          <Text style={{ fontSize: fontSize.sm, color: dayColor }}>{day === null ? MESSAGES.setFollowUp : MESSAGES.followUpOn(day)}</Text>
        </Pressable>
      ) : null}
      {isChoosing ? (
        <OptionSheet
          description={name}
          isOpen
          onClose={() => setIsChoosing(false)}
          onSelect={(next) => void choose(next)}
          options={PERSON_STATUS_CHOICES}
          title={MESSAGES.statusTitle}
          value={isPersonStatus(person.status) ? person.status : null}
        />
      ) : null}
      {isScheduling ? <FollowUpSheet onClose={() => setIsScheduling(false)} person={person} /> : null}
    </View>
  );
}
