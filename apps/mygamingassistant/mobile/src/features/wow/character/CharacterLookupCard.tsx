import { CHARACTER_GEAR_NOTE } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { FIELD_PRESETS, FormField, LoadingButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { useCharacterLookup } from "../../../hooks/useCharacterLookup";

/** First name and surname, then Look up. Why a lookup failed shows under the field, above the button. */
export default function CharacterLookupCard() {
  const { colors, spacing, radius, fontSize } = useTheme();
  const { name, problem, isLooking, type, submit } = useCharacterLookup();
  const text = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View style={{ gap: spacing.md, padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{CHARACTER_COPY.lookupPrompt}</Text>
      <FormField
        {...FIELD_PRESETS.otherName}
        autoCorrect={false}
        editable={!isLooking}
        error={problem}
        label={CHARACTER_COPY.lookupLabel}
        onChangeText={type}
        onSubmitEditing={() => void submit()}
        placeholder={CHARACTER_COPY.lookupPlaceholder}
        returnKeyType="search"
        // The key leaves the keyboard up, for a name still to be corrected; sending a request puts it away.
        submitBehavior="submit"
        value={name}
      />
      <LoadingButton disabled={!name.trim()} isLoading={isLooking} loadingText={CHARACTER_COPY.lookingUp} onPress={submit}>
        {CHARACTER_COPY.lookUp}
      </LoadingButton>
      <Text style={text}>{CHARACTER_GEAR_NOTE}</Text>
    </View>
  );
}
