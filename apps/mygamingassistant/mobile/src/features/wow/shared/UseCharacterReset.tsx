import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import type { CharacterDefaultState } from "@mygamingassistant/api-client/wow/types/character/characterDefaultState";
import { LoadingButton, useTheme } from "@platform/mobile";
import { AccessibilityInfo, Text, View } from "react-native";

interface UseCharacterResetProps {
  state: CharacterDefaultState | null;
  /** What is read out once reset, given the name; for a page that isn't about all of faction, class and level. */
  announcement?: (name: string) => string;
}

/**
 * Where a page's faction, class or level starts from the selected character: "From Test Character." while they still do;
 * once typed over, what changed and "Use Test Character's" to go back. Nothing with no character selected, and no claim
 * about its values until Blizzard has given them (the button waits with them).
 */
export default function UseCharacterReset({ state, announcement }: UseCharacterResetProps) {
  const { colors, spacing, fontSize } = useTheme();
  if (!state) return null;
  const note = { fontSize: fontSize.sm, color: colors.mutedForeground };
  const { reset } = state;
  if (!state.overridden) return reset ? <Text style={note}>{CHARACTER_COPY.fromCharacter(state.characterName)}</Text> : null;
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={note}>{CHARACTER_COPY.changedFrom(state.characterName)}</Text>
      {reset ? (
        <LoadingButton
          onPress={() => {
            reset();
            // The note under it changes, which a screen reader wouldn't say.
            AccessibilityInfo.announceForAccessibility((announcement ?? CHARACTER_COPY.resetDone)(state.characterName));
          }}
          variant="secondary"
        >
          {CHARACTER_COPY.resetButton(state.characterName)}
        </LoadingButton>
      ) : null}
    </View>
  );
}
