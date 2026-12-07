import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import type { CharacterDefaultState } from "@mygamingassistant/api-client/wow/types/character/characterDefaultState";
import { LoadingButton, useTheme } from "@platform/mobile";
import { AccessibilityInfo, Text, View } from "react-native";

/**
 * Where a page's faction, class or level starts from the selected character: "From Jason Kwon." while they still do;
 * once typed over, what changed and "Use Jason Kwon's" to go back. Nothing with no character selected.
 */
export default function UseCharacterReset({ state }: { state: CharacterDefaultState | null }) {
  const { colors, spacing, fontSize } = useTheme();
  if (!state) return null;
  const note = { fontSize: fontSize.sm, color: colors.mutedForeground };
  if (!state.overridden) return <Text style={note}>{CHARACTER_COPY.fromCharacter(state.characterName)}</Text>;
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={note}>{CHARACTER_COPY.changedFrom(state.characterName)}</Text>
      <LoadingButton
        onPress={() => {
          state.reset();
          // The note under it changes, which a screen reader wouldn't say.
          AccessibilityInfo.announceForAccessibility(CHARACTER_COPY.resetDone(state.characterName));
        }}
        variant="secondary"
      >
        {CHARACTER_COPY.resetButton(state.characterName)}
      </LoadingButton>
    </View>
  );
}
