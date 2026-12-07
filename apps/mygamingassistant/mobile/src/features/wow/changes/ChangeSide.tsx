import { CHANGES_COPY } from "@mygamingassistant/api-client/wow/data/changes/changesCopy";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { CHANGE_MESSAGES } from "../../../constants/wowChanges";

interface ChangeSideProps {
  /** "Classic" or "Forever". */
  side: string;
  /** Null = the game doesn't have it. */
  value: string | null;
}

/** One side of a changed line. A dash alone would be read as a dash, so it is read as "not there". */
export default function ChangeSide({ side, value }: ChangeSideProps) {
  const { colors, fontSize } = useTheme();
  return (
    <Text accessibilityLabel={`${side}: ${value ?? CHANGE_MESSAGES.notThere}`} style={{ fontSize: fontSize.sm, color: colors.foreground }}>
      <Text style={{ color: colors.mutedForeground }}>{side}: </Text>
      {value ?? CHANGES_COPY.notThere}
    </Text>
  );
}
