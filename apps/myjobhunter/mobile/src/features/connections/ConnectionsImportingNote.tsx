import { ClampedText, LARGE_TEXT_FILE_NAME_LINES, useAnnouncement, useTheme } from "@platform/mobile";
import { ActivityIndicator, Text, View } from "react-native";
import { PHONE_CONNECTIONS_MESSAGES as PHONE } from "../../constants/connections";
import type { ConnectionsImportingNoteProps } from "../../types/ConnectionsImportingNoteProps";

/** An import in flight: a spinner, the file's name and what to do meanwhile. Nothing to press: it can't be taken back once sent. */
export default function ConnectionsImportingNote({ name }: ConnectionsImportingNoteProps) {
  const { colors, spacing, fontSize } = useTheme();
  useAnnouncement(`${PHONE.importingHeading} ${PHONE.importingBody}`);
  return (
    <View accessible accessibilityLabel={name ? `${PHONE.importingHeading} ${name}. ${PHONE.importingBody}` : `${PHONE.importingHeading} ${PHONE.importingBody}`} accessibilityRole="progressbar" accessibilityState={{ busy: true }} style={{ gap: spacing.xs }} testID="connections-importing">
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <ActivityIndicator color={colors.primary} />
        <Text style={{ flexShrink: 1, fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{PHONE.importingHeading}</Text>
      </View>
      {name ? (
        <ClampedText ellipsizeMode="middle" largeTextNumberOfLines={LARGE_TEXT_FILE_NAME_LINES} numberOfLines={1} style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
          {name}
        </ClampedText>
      ) : null}
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{PHONE.importingBody}</Text>
    </View>
  );
}
