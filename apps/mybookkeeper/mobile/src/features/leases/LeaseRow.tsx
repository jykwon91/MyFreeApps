import type { SignedLeaseStatus } from "@mybookkeeper/api-client/types/lease/signed-lease-status";
import { Chip, ClampedText, MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { leaseCountdown, leaseIsInEffect, leaseStatusLabel, leaseTerm } from "./leaseDisplay";

interface LeaseRowProps {
  /** Left out on a tenant's own page, where the name is already at the top. */
  name?: string;
  status: SignedLeaseStatus;
  startsOn: string | null;
  endsOn: string | null;
  /** When it was made and signed, for a row that shows them (the lease list does, as the website's table does). */
  datesLine?: string | null;
  isInset?: boolean;
  /** Buttons beside the row, outside what opens the lease. */
  trailing?: ReactNode;
  onPress: () => void;
}

export default function LeaseRow({ name, status, startsOn, endsOn, datesLine = null, isInset = false, trailing, onPress }: LeaseRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const term = leaseTerm(startsOn, endsOn);
  const countdown = leaseCountdown(status, endsOn);
  const label = leaseStatusLabel(status);
  const secondaryText = { fontSize: fontSize.sm, color: colors.mutedForeground };

  return (
    <View style={{ flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: colors.border }}>
      <Pressable
        accessibilityLabel={[name, label, term, countdown, datesLine].filter(Boolean).join(", ")}
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => ({
          flex: 1,
          minHeight: MIN_TOUCH_TARGET,
          gap: spacing.xs,
          paddingLeft: isInset ? 0 : spacing.lg,
          paddingRight: trailing ? spacing.sm : isInset ? 0 : spacing.lg,
          paddingVertical: spacing.md,
          backgroundColor: pressed ? colors.muted : colors.background,
        })}
      >
        {name ? (
          <ClampedText numberOfLines={1} style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
            {name}
          </ClampedText>
        ) : null}
        <Text style={name ? secondaryText : { fontSize: fontSize.md, color: colors.foreground }}>{term}</Text>
        {datesLine ? <Text style={secondaryText}>{datesLine}</Text> : null}
        <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.sm }}>
          {leaseIsInEffect(status) ? null : <Chip label={label} />}
          {countdown ? <Text style={secondaryText}>{countdown}</Text> : null}
        </View>
      </Pressable>
      {trailing}
    </View>
  );
}
