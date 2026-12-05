import { useTheme } from "@platform/mobile";
import { Keyboard, Text } from "react-native";
import LinkRow from "./LinkRow";

interface SheetRowProps {
  label: string;
  onPress: () => void;
}

/** A ruled row that opens a sheet of explanation. */
export default function SheetRow({ label, onPress }: SheetRowProps) {
  const { colors, fontSize } = useTheme();

  function open() {
    // Left up, a field's keyboard comes back over the screen when the sheet closes (Android).
    Keyboard.dismiss();
    onPress();
  }

  return (
    <LinkRow isRuled label={label} onPress={open}>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{label}</Text>
    </LinkRow>
  );
}
