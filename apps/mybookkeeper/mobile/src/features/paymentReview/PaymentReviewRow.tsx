import { attributionPayoutLabel } from "@mybookkeeper/api-client/constants/attributionLabels";
import { PERSONAL_TRANSFER_LABELS } from "@mybookkeeper/api-client/constants/personalTransferLabels";
import type { AttributionReviewItem } from "@mybookkeeper/api-client/types/attribution/attribution-review-item";
import { formatCurrency } from "@platform/core/utils/currency";
import { ClampedText, ListRowTitle, LoadingButton, useTheme } from "@platform/mobile";
import { useRef, useState } from "react";
import { Text, View } from "react-native";
import { PAYMENT_REVIEW_MESSAGES as MESSAGES } from "../../constants/paymentReview";
import type { TenantChoice } from "../../types/TenantChoice";
import TenantPickerSheet from "../tenants/TenantPickerSheet";
import { shortDate } from "../transactions/transactionDisplay";
import {
  confirmActionLabel,
  confirmHouseActionLabel,
  confirmLabel,
  houseChoices,
  isPayout,
  payerName,
  personalTransferActionLabel,
  pickActionLabel,
  pickLabel,
  proposedTarget,
  rowLabel,
  skipActionLabel,
  lapsedLine,
  suggestionLine,
} from "./paymentReviewDisplay";
import PaymentReviewHouseChoice from "./PaymentReviewHouseChoice";
import PaymentReviewPropertySheet from "./PaymentReviewPropertySheet";
import { usePaymentReviewActions } from "./usePaymentReviewActions";

interface PaymentReviewRowProps {
  item: AttributionReviewItem;
  canWrite: boolean;
}

export default function PaymentReviewRow({ item, canWrite }: PaymentReviewRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { isConfirming, isSkipping, isMarkingPersonal, linkTenant, linkTenantAtHouse, bookProperty, askToLinkTenant, askToSkip, markPersonalTransfer } =
    usePaymentReviewActions(item);
  // A sheet loads its list when it first mounts, so a row nobody opens loads nothing.
  const [hasOpenedSheet, setHasOpenedSheet] = useState(false);
  const [isPicking, setIsPicking] = useState(false);
  const picked = useRef<TenantChoice | null>(null);
  const transaction = item.transaction;
  const payout = isPayout(item);
  const target = proposedTarget(item);
  const houses = houseChoices(item);
  const isBusy = isConfirming || isSkipping || isMarkingPersonal;
  const amount = transaction ? formatCurrency(Number(transaction.amount)) : null;
  const dateLine = transaction
    ? [shortDate(transaction.transaction_date), payout && transaction.channel ? attributionPayoutLabel(transaction.channel) : null].filter(Boolean).join(" · ")
    : null;
  const sheetDescription = `${[amount, `from ${payerName(item)}`, transaction ? `on ${shortDate(transaction.transaction_date)}` : null].filter(Boolean).join(" ")}.`;

  function openSheet(): void {
    setHasOpenedSheet(true);
    setIsPicking(true);
  }

  function pick(choice: TenantChoice): void {
    picked.current = choice;
    setIsPicking(false);
  }

  // An Alert raised while the sheet is still closing can be lost on iOS.
  function actOnPick(): void {
    const choice = picked.current;
    picked.current = null;
    if (!choice) return;
    if (payout) void bookProperty(choice);
    else askToLinkTenant(choice);
  }

  function confirmProposed(proposed: { id: string; name: string }): void {
    if (payout) void bookProperty(proposed);
    else void linkTenant(proposed);
  }

  const Sheet = payout ? PaymentReviewPropertySheet : TenantPickerSheet;

  return (
    <View style={{ gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border }}>
      <View accessible accessibilityLabel={rowLabel(item)} style={{ gap: spacing.xs }}>
        <ListRowTitle
          aside={amount ? <Text style={{ fontSize: fontSize.md, fontWeight: "600", fontVariant: ["tabular-nums"], color: colors.positiveText }}>{amount}</Text> : null}
          title={payerName(item)}
        />
        {dateLine ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{dateLine}</Text> : null}
        {transaction?.description ? (
          <ClampedText numberOfLines={2} style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
            {transaction.description}
          </ClampedText>
        ) : null}
        <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{suggestionLine(item)}</Text>
        {lapsedLine(item) ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{lapsedLine(item)}</Text> : null}
      </View>
      {canWrite ? (
        <View style={{ gap: spacing.sm }}>
          {target ? (
            <>
              {houses.length > 0 ? (
                <PaymentReviewHouseChoice
                  accessibilityLabel={confirmHouseActionLabel(item)}
                  houses={houses}
                  isBusy={isBusy}
                  isConfirming={isConfirming}
                  onConfirm={(house) => void linkTenantAtHouse(target, house)}
                />
              ) : (
                <LoadingButton
                  accessibilityLabel={confirmActionLabel(item, target)}
                  disabled={isBusy}
                  isLoading={isConfirming}
                  loadingText={MESSAGES.saving}
                  onPress={() => confirmProposed(target)}
                >
                  {confirmLabel(item, target)}
                </LoadingButton>
              )}
              <LoadingButton accessibilityLabel={pickActionLabel(item)} disabled={isBusy} onPress={openSheet} variant="secondary">
                {pickLabel(item)}
              </LoadingButton>
            </>
          ) : (
            <LoadingButton
              accessibilityLabel={pickActionLabel(item)}
              disabled={isBusy}
              isLoading={isConfirming}
              loadingText={MESSAGES.saving}
              onPress={openSheet}
            >
              {pickLabel(item)}
            </LoadingButton>
          )}
          {payout ? null : (
            <LoadingButton
              accessibilityHint={MESSAGES.personalTransferHint}
              accessibilityLabel={personalTransferActionLabel(item)}
              disabled={isBusy}
              isLoading={isMarkingPersonal}
              loadingText={PERSONAL_TRANSFER_LABELS.markOnCardPending}
              onPress={() => void markPersonalTransfer()}
              variant="secondary"
            >
              {PERSONAL_TRANSFER_LABELS.markOnCard}
            </LoadingButton>
          )}
          <LoadingButton
            accessibilityHint={MESSAGES.skipHint}
            accessibilityLabel={skipActionLabel(item)}
            disabled={isBusy}
            isLoading={isSkipping}
            loadingText={MESSAGES.skipping}
            onPress={askToSkip}
            variant="ghost"
          >
            {MESSAGES.skip}
          </LoadingButton>
        </View>
      ) : null}
      {hasOpenedSheet ? (
        <Sheet description={sheetDescription} isOpen={isPicking} onClose={() => setIsPicking(false)} onClosed={actOnPick} onPick={pick} />
      ) : null}
    </View>
  );
}
