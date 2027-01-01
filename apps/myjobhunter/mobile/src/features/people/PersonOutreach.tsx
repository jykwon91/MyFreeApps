import { FOLLOW_UP_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/followUpMessages";
import { OUTREACH_DRAFT_MESSAGES as DRAFT_MESSAGES } from "@myjobhunter/api-client/constants/outreachDraftMessages";
import { formatCalendarDate } from "@myjobhunter/api-client/utils/formatCalendarDate";
import { formatPersonStatus } from "@myjobhunter/api-client/utils/formatPersonStatus";
import { personDisplayName } from "@myjobhunter/api-client/utils/personDisplayName";
import { personStatusTone } from "@myjobhunter/api-client/utils/personStatusTone";
import { showsFollowUp } from "@myjobhunter/api-client/utils/showsFollowUp";
import { Chip, MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { PHONE_DRAFT_MESSAGES } from "../../constants/outreachDraft";
import { PHONE_PEOPLE_MESSAGES } from "../../constants/people";
import type { PersonOutreachControlsProps } from "../../types/PersonOutreachControlsProps";
import { usePersonOutreachActions } from "./PersonOutreachContext";

/**
 * Where outreach to one person stands, when to follow up, and what to write to them: each a tap, in the sheets of
 * the enclosing PersonOutreachHost. All wait while the status saves, so the date sheet never opens on a date
 * the save is about to replace. "Due" shows in red once the day arrives.
 */
export default function PersonOutreach({ person, isLocked = false }: PersonOutreachControlsProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { isSaving: isAnySaving, chooseStatus, chooseDate, chooseDraft } = usePersonOutreachActions();
  const isSaving = isAnySaving(person.id);
  const name = personDisplayName(person);
  const status = formatPersonStatus(person.status);
  const day = person.next_follow_up_on === null ? null : formatCalendarDate(person.next_follow_up_on);
  const dayColor = person.follow_up_due ? colors.destructive : colors.mutedForeground;
  const followUp = day === null ? MESSAGES.setFollowUp : MESSAGES.followUpOn(day);

  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.md }}>
      <Pressable
        accessibilityHint={PHONE_PEOPLE_MESSAGES.statusHint}
        accessibilityLabel={isSaving ? PHONE_PEOPLE_MESSAGES.statusSaving(status, name) : PHONE_PEOPLE_MESSAGES.spokenName(status, name)}
        accessibilityRole="button"
        accessibilityState={{ busy: isSaving, disabled: isSaving || isLocked }}
        disabled={isSaving || isLocked}
        onPress={() => chooseStatus(person)}
        style={{ minHeight: MIN_TOUCH_TARGET, minWidth: MIN_TOUCH_TARGET, flexDirection: "row", alignItems: "center", justifyContent: "center" }}
      >
        {/* The chip keeps its width while saving, so what sits beside it doesn't slide under a finger. */}
        <View style={{ opacity: isSaving ? 0.4 : 1 }}>
          <Chip label={status} tone={personStatusTone(person.status)} />
        </View>
        {isSaving ? <ActivityIndicator color={colors.primary} size="small" style={{ position: "absolute" }} testID="status-saving" /> : null}
      </Pressable>
      {showsFollowUp(person) ? (
        <Pressable
          accessibilityHint={PHONE_PEOPLE_MESSAGES.followUpHint}
          accessibilityLabel={PHONE_PEOPLE_MESSAGES.spokenName(person.follow_up_due ? PHONE_PEOPLE_MESSAGES.dueFollowUp(MESSAGES.due, followUp) : followUp, name)}
          accessibilityRole="button"
          accessibilityState={{ disabled: isSaving || isLocked }}
          disabled={isSaving || isLocked}
          onPress={() => chooseDate(person)}
          style={{ minHeight: MIN_TOUCH_TARGET, flexDirection: "row", alignItems: "center", gap: spacing.xs }}
        >
          {person.follow_up_due ? <Text style={{ fontSize: fontSize.sm, fontWeight: "700", color: dayColor }}>{MESSAGES.due}</Text> : null}
          <Text style={{ fontSize: fontSize.sm, color: dayColor }}>{followUp}</Text>
        </Pressable>
      ) : null}
      <Pressable
        accessibilityHint={PHONE_DRAFT_MESSAGES.openHint}
        accessibilityLabel={PHONE_PEOPLE_MESSAGES.spokenName(DRAFT_MESSAGES.open, name)}
        accessibilityRole="button"
        accessibilityState={{ disabled: isSaving || isLocked }}
        disabled={isSaving || isLocked}
        onPress={() => chooseDraft(person)}
        style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center" }}
      >
        <Text style={{ fontSize: fontSize.sm, color: colors.primary }}>{DRAFT_MESSAGES.open}</Text>
      </Pressable>
    </View>
  );
}
