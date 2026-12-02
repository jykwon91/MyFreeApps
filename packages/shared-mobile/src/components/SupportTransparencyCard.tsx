import { TRANSPARENCY_MESSAGES } from "@platform/core/constants/support";
import { useTransparency } from "@platform/core/hooks/useTransparency";
import { formatCurrency } from "@platform/core/utils/currency";
import { breakEvenStatusLine, deriveBreakEven } from "@platform/core/utils/support/breakEven";
import { timeAgo } from "@platform/core/utils/timeAgo";
import { Text, View } from "react-native";
import { useTheme } from "../theme/useTheme";
import type { SupportTransparencyCardProps } from "../types/SupportTransparencyCardProps";
import Chip from "./Chip";
import ProgressBar from "./ProgressBar";
import SectionError from "./SectionError";
import SettingsCard from "./SettingsCard";
import SupportTransparencySkeleton from "./SupportTransparencySkeleton";

const CENTS_PER_DOLLAR = 100;

/** This month's running costs against donations. Nothing shows until the costs are set. */
export default function SupportTransparencyCard({ apiBaseUrl, onRetry }: SupportTransparencyCardProps) {
  const { colors, spacing, fontSize } = useTheme();
  const result = useTransparency(apiBaseUrl);

  if (result.status === "loading") return <SupportTransparencySkeleton />;
  if (result.status === "error") {
    return (
      <SettingsCard>
        <SectionError
          message={TRANSPARENCY_MESSAGES.unavailable}
          onRetry={onRetry}
          retryLabel={TRANSPARENCY_MESSAGES.retry}
          retryingLabel={TRANSPARENCY_MESSAGES.retrying}
        />
      </SettingsCard>
    );
  }

  const { data } = result;
  if (!data.configured) return null;

  const state = deriveBreakEven(data.donations_cents, data.costs_cents);
  const statusLine = breakEvenStatusLine(state);
  const mutedStyle = { color: colors.mutedForeground, fontSize: fontSize.sm } as const;
  const figureStyle = { color: colors.foreground, fontSize: fontSize.sm, fontWeight: "600" } as const;

  return (
    <SettingsCard>
      <Text accessibilityRole="header" style={{ color: colors.foreground, fontSize: fontSize.md, fontWeight: "600" }}>
        {TRANSPARENCY_MESSAGES.runningCosts(data.month)}
      </Text>
      {state.goalMet ? <Chip label={TRANSPARENCY_MESSAGES.goalMet} tone="success" /> : null}
      <View style={{ gap: spacing.xs }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing.md }}>
          <Text style={mutedStyle}>{TRANSPARENCY_MESSAGES.donations}</Text>
          <Text style={figureStyle}>{formatCurrency(data.donations_cents / CENTS_PER_DOLLAR)}</Text>
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing.md }}>
          <Text style={mutedStyle}>{TRANSPARENCY_MESSAGES.serverCosts}</Text>
          <Text style={figureStyle}>{formatCurrency(data.costs_cents / CENTS_PER_DOLLAR)}</Text>
        </View>
      </View>
      <ProgressBar
        accessibilityLabel={TRANSPARENCY_MESSAGES.progressLabel}
        completed={data.donations_cents}
        tone={state.tone}
        total={data.costs_cents}
        valueText={statusLine}
      />
      {/* The bar speaks this as its value, so a screen reader skips the printed copy. */}
      <Text accessibilityElementsHidden importantForAccessibility="no" style={mutedStyle}>
        {statusLine}
      </Text>
      {data.updated_at ? <Text style={{ ...mutedStyle, fontSize: fontSize.xs }}>{TRANSPARENCY_MESSAGES.lastSynced(timeAgo(data.updated_at))}</Text> : null}
    </SettingsCard>
  );
}
