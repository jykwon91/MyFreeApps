import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import LinkRow from "./LinkRow";

interface SheetRowProps {
  label: string;
  onPress: () => void;
}

/** A ruled row that opens a sheet of explanation. */
export default function SheetRow({ label, onPress }: SheetRowProps) {
  const { colors, fontSize } = useTheme();
  return (
    <LinkRow isRuled label={label} onPress={onPress}>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{label}</Text>
    </LinkRow>
  );
}
