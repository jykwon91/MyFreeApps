import type { SignedLeaseAttachment } from "@mybookkeeper/api-client/types/lease/signed-lease-attachment";
import { LoadingButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { LEASE_MESSAGES } from "../../constants/leases";
import { leaseFileLine } from "./leaseDisplay";

interface LeaseOpenableFileProps {
  file: SignedLeaseAttachment;
  isOpening: boolean;
  /** Another file is being opened, so nothing else should start. */
  isDisabled: boolean;
  onOpen: () => void;
}

/** A lease's file as the applicant page lists it: its name, what it is and when it came in, and Open, or a note that the stored copy is gone. */
export default function LeaseOpenableFile({ file, isOpening, isDisabled, onOpen }: LeaseOpenableFileProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ gap: spacing.xs }}>
        <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{file.filename}</Text>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{leaseFileLine(file)}</Text>
      </View>
      {file.is_available ? (
        <LoadingButton accessibilityLabel={`${LEASE_MESSAGES.open} ${file.filename}`} disabled={isDisabled} isLoading={isOpening} onPress={onOpen} variant="secondary">
          {LEASE_MESSAGES.open}
        </LoadingButton>
      ) : (
        <Text style={{ fontSize: fontSize.sm, color: colors.destructiveText }}>{LEASE_MESSAGES.fileMissing}</Text>
      )}
    </View>
  );
}
