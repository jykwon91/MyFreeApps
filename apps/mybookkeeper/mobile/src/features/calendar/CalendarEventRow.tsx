import type { CalendarEvent } from "@mybookkeeper/api-client/types/calendar/calendar-event";
import { ClampedText, MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text, View } from "react-native";
import CalendarSourceSwatch from "./CalendarSourceSwatch";
import { continuesInto, eventHeadline, eventPlace, eventSpokenLabel, stayDates, stayLength } from "./calendarDisplay";

interface CalendarEventRowProps {
  event: CalendarEvent;
  month: string;
  onPress: () => void;
}

export default function CalendarEventRow({ event, month, onPress }: CalendarEventRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const secondaryText = { fontSize: fontSize.sm, color: colors.mutedForeground };
  const continues = continuesInto(event, month);

  return (
    <Pressable
      accessibilityHint="Opens details"
      accessibilityLabel={eventSpokenLabel(event, month)}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: MIN_TOUCH_TARGET,
        gap: spacing.xs,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.md,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        backgroundColor: pressed ? colors.muted : colors.background,
      })}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <CalendarSourceSwatch source={event.source} />
        <ClampedText numberOfLines={1} style={{ flex: 1, fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
          {eventHeadline(event)}
        </ClampedText>
      </View>
      <ClampedText numberOfLines={1} style={secondaryText}>
        {eventPlace(event)}
      </ClampedText>
      <Text style={secondaryText}>
        {[`${stayDates(event)} · ${stayLength(event)}`, continues].filter(Boolean).join(", ")}
      </Text>
    </Pressable>
  );
}
