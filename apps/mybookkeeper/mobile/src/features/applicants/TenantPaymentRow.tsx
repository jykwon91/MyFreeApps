import type { RentPayment } from "@mybookkeeper/api-client/types/rent/rent-payment";
import type { Transaction } from "@mybookkeeper/api-client/types/transaction/transaction";
import { Chip, ClampedText, ListRowTitle, MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { TENANT_PAYMENT_MESSAGES } from "../../constants/tenantPayments";
import RentOverpaymentAction from "../rent/RentOverpaymentAction";
import { categoryLabel, displayAmount, isMoneyIn, shortDate, spokenAmount, spokenDate, statusLabel } from "../transactions/transactionDisplay";

interface TenantPaymentRowProps {
  applicantId: string;
  payment: Transaction;
  /** The ledger's view of this payment, given only to someone who can change it. */
  rent: RentPayment | null;
  rentNote: string | null;
}

export default function TenantPaymentRow({ applicantId, payment, rent, rentNote }: TenantPaymentRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const payer = payment.payer_name || payment.vendor || TENANT_PAYMENT_MESSAGES.unnamedPayer;
  const category = categoryLabel(payment.category);
  const isApproved = payment.status === "approved";

  return (
    <View>
      <Pressable
        accessibilityHint={TENANT_PAYMENT_MESSAGES.openHint}
        accessibilityLabel={[payer, category, spokenAmount(payment), spokenDate(payment.transaction_date), isApproved ? null : statusLabel(payment.status).toLowerCase(), rentNote].filter(Boolean).join(", ")}
        accessibilityRole="button"
        onPress={() => router.push(`/transactions/${payment.id}`)}
        style={({ pressed }) => ({ minHeight: MIN_TOUCH_TARGET, gap: spacing.xs, paddingVertical: spacing.sm, backgroundColor: pressed ? colors.muted : undefined })}
      >
        <ListRowTitle
          aside={
            <Text style={{ fontSize: fontSize.md, fontWeight: "600", fontVariant: ["tabular-nums"], color: isMoneyIn(payment) ? colors.positiveText : colors.foreground }}>
              {displayAmount(payment)}
            </Text>
          }
          title={payer}
          weight="regular"
        />
        <ClampedText numberOfLines={1} style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
          {`${shortDate(payment.transaction_date)} · ${category}`}
        </ClampedText>
        {rentNote ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{rentNote}</Text> : null}
        {isApproved ? null : <Chip label={statusLabel(payment.status)} />}
      </Pressable>
      {rent ? <RentOverpaymentAction applicantId={applicantId} rent={rent} /> : null}
    </View>
  );
}
