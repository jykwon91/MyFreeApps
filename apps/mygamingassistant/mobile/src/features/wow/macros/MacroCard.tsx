import type { MacroSyntax } from "@mygamingassistant/api-client/wow/types/macros/macroSyntax";
import { useTheme, useToneColor } from "@platform/mobile";
import { Platform, Text, View } from "react-native";
import { MONOSPACE_FONT } from "../../../constants/fonts";
import { MACRO_CARD_TEST_ID, MACRO_MESSAGES, MACRO_TEXT_TEST_ID } from "../../../constants/wowMacros";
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
}

/** One macro: what it does, its text, how long it is, whether its names check out, and Copy and Share. */
export default function MacroCard({ title, summary, text, names = [], missing = [], unconfirmed = [] }: MacroCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const warning = useToneColor("warning");
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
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
      <Text style={muted}>{MACRO_MESSAGES.meta(text.length, names.length > 0 && missing.length === 0)}</Text>
      {missing.length > 0 ? (
        <Text style={{ padding: spacing.sm, fontSize: fontSize.sm, color: warning?.foreground, backgroundColor: warning?.background }}>
          {MACRO_MESSAGES.namesMissing(missing)}
        </Text>
      ) : null}
      {unconfirmed.length > 0 ? <MacroUnconfirmed syntax={unconfirmed} /> : null}
      <MacroLineActions text={text} title={title} />
    </View>
  );
}
