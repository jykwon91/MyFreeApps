import { MACRO_MAX_LENGTH } from "@mygamingassistant/api-client/wow/data/macros/macroMaxLength";
import { MACROS_COPY } from "@mygamingassistant/api-client/wow/data/macros/macrosCopy";
import type { MacroSyntax } from "@mygamingassistant/api-client/wow/types/macros/macroSyntax";
import { useTheme, useToneColor } from "@platform/mobile";
import type { ReactNode } from "react";
import { Platform, Text, View } from "react-native";
import { MONOSPACE_FONT } from "../../../constants/fonts";
import { MACRO_CARD_TEST_ID, MACRO_TEXT_TEST_ID } from "../../../constants/wowMacros";
import MacroLineActions from "../shared/MacroLineActions";
import MacroUnconfirmed from "./MacroUnconfirmed";

interface MacroCardProps {
  title: string;
  summary: string;
  text: string;
  /** Spell and item names the macro uses; none for a template the player fills in. */
  names?: readonly string[];
  /** Names the Forever client doesn't have. */
  missing?: readonly string[];
  unconfirmed?: readonly MacroSyntax[];
  /** Something to put right before copying: shown just above the buttons. */
  notice?: ReactNode;
}

/** One macro: what it does, its text, how long it is, whether its names check out, and Copy and Share. */
export default function MacroCard({ title, summary, text, names = [], missing = [], unconfirmed = [], notice }: MacroCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const warning = useToneColor("warning");
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  // Over the game's limit the count is the problem, so it stops being a quiet line.
  const countStyle = text.length > MACRO_MAX_LENGTH ? { fontSize: fontSize.sm, fontWeight: "600" as const, color: warning?.foreground } : muted;
  return (
    <View
      style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
      testID={MACRO_CARD_TEST_ID}
    >
      <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
        {title}
      </Text>
      <Text style={muted}>{summary}</Text>
      <View style={{ padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.muted }}>
        <Text selectable style={{ fontFamily: Platform.select(MONOSPACE_FONT), fontSize: fontSize.sm, color: colors.foreground }} testID={MACRO_TEXT_TEST_ID}>
          {text}
        </Text>
      </View>
      <Text style={countStyle}>{MACROS_COPY.phoneCharacterCount(text.length, names.length > 0 && missing.length === 0)}</Text>
      {missing.length > 0 ? (
        <Text style={{ padding: spacing.sm, fontSize: fontSize.sm, color: warning?.foreground, backgroundColor: warning?.background }}>
          {MACROS_COPY.phoneNamesMissing(missing)}
        </Text>
      ) : null}
      {unconfirmed.length > 0 ? <MacroUnconfirmed syntax={unconfirmed} /> : null}
      {notice}
      <MacroLineActions text={text} title={title} />
    </View>
  );
}
