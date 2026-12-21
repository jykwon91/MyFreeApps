import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { COMPARE_TEST_IDS } from "../../../constants/wowCompare";
import { useWowToneColors } from "../../../hooks/useWowToneColors";

interface CompareEditedMarkProps {
  /** The game-file value, as the player would read it. */
  gameFileValue: string;
}

/** Marks a number the player changed from the game-file value, in words as well as colour. */
export default function CompareEditedMark({ gameFileValue }: CompareEditedMarkProps) {
  const { fontSize } = useTheme();
  const tones = useWowToneColors();
  return (
    <Text accessibilityLabel={`${COMPARE_COPY.edited}${COMPARE_COPY.editedWas(gameFileValue)}`} style={{ fontSize: fontSize.xs, fontWeight: "600", color: tones.caution }} testID={COMPARE_TEST_IDS.edited}>
      {COMPARE_COPY.edited}
    </Text>
  );
}
