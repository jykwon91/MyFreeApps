import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import { MAX_TOOLTIP_TEXT_CHARS } from "@mygamingassistant/api-client/wow/data/compare/compareConfig";
import { parseTooltipText, type ParsedTooltip } from "@mygamingassistant/api-client/wow/parsing/parseTooltipText";
import { FormField, LoadingButton, useTheme } from "@platform/mobile";
import { useState } from "react";
import { View } from "react-native";

interface CompareTextReaderProps {
  onRead: (parsed: ParsedTooltip) => void;
}

/** Paste an item's tooltip text and read it on the phone: no upload, no account. */
export default function CompareTextReader({ onRead }: CompareTextReaderProps) {
  const { spacing } = useTheme();
  const [text, setText] = useState("");
  return (
    <View style={{ gap: spacing.sm }}>
      <FormField
        autoCapitalize="none"
        autoCorrect={false}
        label={COMPARE_COPY.textLabel}
        maxLength={MAX_TOOLTIP_TEXT_CHARS}
        multiline
        onChangeText={setText}
        placeholder={COMPARE_COPY.textPlaceholder}
        value={text}
      />
      <LoadingButton disabled={text.trim() === ""} onPress={() => onRead(parseTooltipText(text))} variant="secondary">
        {COMPARE_COPY.readText}
      </LoadingButton>
    </View>
  );
}
