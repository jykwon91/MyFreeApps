import type { SignedLeaseAttachment } from "@mybookkeeper/api-client/types/lease/signed-lease-attachment";
import { CheckboxBox, ClampedText, MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text, View } from "react-native";
import { EMAIL_CHECKBOX_SIZE, LEASE_MESSAGES } from "../../constants/leases";

interface EmailFileRowProps {
  file: SignedLeaseAttachment;
  isChecked: boolean;
  isDisabled: boolean;
  onPress: () => void;
}

/** One file of the lease, to tick for the tenant email. A file whose stored copy is gone can't be attached, so it is dimmed. */
export default function EmailFileRow({ file, isChecked, isDisabled, onPress }: EmailFileRowProps) {
  const { colors, spacing, fontSize, radius } = useTheme();
  const isOff = isDisabled || !file.is_available;
  return (
    <Pressable
      accessibilityHint={file.is_available ? undefined : LEASE_MESSAGES.emailFileMissing}
      accessibilityLabel={file.filename}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: isChecked, disabled: isOff }}
      disabled={isOff}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: MIN_TOUCH_TARGET,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        borderWidth: 1,
        borderRadius: radius.md,
        borderColor: colors.border,
        backgroundColor: pressed || isChecked ? colors.muted : colors.background,
        opacity: isOff ? 0.6 : 1,
      })}
    >
      <CheckboxBox isChecked={isChecked} isDisabled={isOff} size={EMAIL_CHECKBOX_SIZE} variant="filled" />
      <View style={{ flex: 1 }}>
        <ClampedText numberOfLines={2} style={{ fontSize: fontSize.md, color: colors.foreground }}>
          {file.filename}
        </ClampedText>
        {file.is_available ? null : <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{LEASE_MESSAGES.emailFileMissing}</Text>}
      </View>
    </Pressable>
  );
}
