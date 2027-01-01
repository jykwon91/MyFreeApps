import { TextInput, useWindowDimensions } from "react-native";
import { useTheme } from "../theme/useTheme";
import type { InputSizerProps } from "../types/InputSizerProps";
import { formFieldInputStyle } from "../utils/formFieldInputStyle";
import { multilineFieldMinHeight } from "../utils/multilineFieldMinHeight";

/** The invisible twin of the `TextInput` `FormField` draws: the same style, so the bar laid over it is as tall as the field. */
export default function InputSizer({ noteMinHeight }: InputSizerProps) {
  const theme = useTheme();
  const { fontScale, height: windowHeight } = useWindowDimensions();
  const isNote = noteMinHeight !== undefined;
  return (
    <TextInput
      editable={false}
      multiline={isNote}
      style={[
        formFieldInputStyle(theme, { isMultiline: isNote, hasTrailing: false }),
        isNote ? { minHeight: multilineFieldMinHeight({ minHeight: noteMinHeight }, fontScale, windowHeight) } : null,
      ]}
    />
  );
}
