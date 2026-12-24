import { FIELD_PRESETS, FormField, LoadingButton, useAnnouncement, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { RAID_ENTRY_COPY, RAID_TEST_IDS } from "../../../constants/wowRaid";
import { useRaidLinkEntry } from "../../../hooks/useRaidLinkEntry";

/** The raid link's field, with Paste and Open raid. Open is always there once something is typed: what is wrong with the text is said under the field. */
export default function RaidLinkCard() {
  const { colors, spacing, radius, fontSize } = useTheme();
  const { input, text, problem, isPlanner, type, submit, paste } = useRaidLinkEntry();
  // Said once each time the field turns into a planner link, since the text under the field changes without the reader touching it.
  useAnnouncement(isPlanner ? RAID_ENTRY_COPY.plannerNote : undefined, "polite");
  const note = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View style={{ gap: spacing.md, padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={RAID_TEST_IDS.entry}>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{RAID_ENTRY_COPY.explainer}</Text>
      <FormField
        {...FIELD_PRESETS.url}
        error={problem}
        label={RAID_ENTRY_COPY.label}
        onChangeText={type}
        onSubmitEditing={submit}
        placeholder={RAID_ENTRY_COPY.placeholder}
        ref={input}
        returnKeyType="go"
        spellCheck={false}
        submitBehavior="submit"
        testID={RAID_TEST_IDS.field}
        value={text}
      />
      {isPlanner ? <Text style={note}>{RAID_ENTRY_COPY.plannerNote}</Text> : null}
      <LoadingButton disabled={!text.trim()} onPress={submit}>
        {RAID_ENTRY_COPY.open}
      </LoadingButton>
      <LoadingButton onPress={paste} variant="secondary">
        {RAID_ENTRY_COPY.paste}
      </LoadingButton>
    </View>
  );
}
