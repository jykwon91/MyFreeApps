import { View } from "react-native";
import { CHARACTER_TONE_DOT_SIZE } from "../../../../constants/wowCharacter";

/** A small coloured disc beside words that already say the same thing. Hidden from a screen reader. */
export default function CharacterToneDot({ color }: { color: string }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: CHARACTER_TONE_DOT_SIZE, height: CHARACTER_TONE_DOT_SIZE, borderRadius: CHARACTER_TONE_DOT_SIZE / 2, backgroundColor: color }}
    />
  );
}
