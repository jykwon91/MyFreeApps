import { PLAID_ITEM_STATUS_ACTIVE } from "@mybookkeeper/api-client/constants/plaidItemStatuses";
import { PLAID_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/plaidMessages";
import type { PlaidItem } from "@mybookkeeper/api-client/types/plaid/plaid-item";
import { plaidItemStatusNote } from "@mybookkeeper/api-client/utils/plaidItemStatusNote";
import { ClampedText, LoadingButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { BANK_CONNECTION_MESSAGES as MESSAGES } from "../../constants/bankConnections";

interface ConnectedBankRowProps {
  item: PlaidItem;
  /** Shown only to someone who may change things, and only when the bank wants a sign-in or the connection broke. */
  canReconnect: boolean;
  /** Link is opening or open for this connection. */
  isReconnecting: boolean;
  /** Link is open for something, so no other start is offered. */
  isLinkBusy: boolean;
  onReconnect: (itemId: string) => void;
}

/** One bank connection: its name, how many accounts it brings, and its health; Reconnect when it needs a sign-in. */
export default function ConnectedBankRow({ item, canReconnect, isReconnecting, isLinkBusy, onReconnect }: ConnectedBankRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const bank = item.institution_name ?? MSG.unknownBank;
  const accounts = MSG.accountCount(item.account_count);
  const note = plaidItemStatusNote(item);
  const isActive = item.status === PLAID_ITEM_STATUS_ACTIVE;
  return (
    <View style={{ gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border }} testID="connected-bank-row">
      <View accessible accessibilityLabel={MESSAGES.rowLabel(bank, accounts, note)} style={{ gap: spacing.xs }}>
        <ClampedText numberOfLines={2} style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
          {bank}
        </ClampedText>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{accounts}</Text>
        <Text style={{ fontSize: fontSize.sm, color: isActive ? colors.mutedForeground : colors.destructiveText }} testID="connected-bank-status">
          {note}
        </Text>
      </View>
      {canReconnect && !isActive ? (
        <LoadingButton
          accessibilityLabel={MESSAGES.reconnectLabel(bank)}
          disabled={isLinkBusy && !isReconnecting}
          isLoading={isReconnecting}
          loadingText={MSG.connecting}
          onPress={() => onReconnect(item.id)}
          variant="secondary"
        >
          {MSG.reconnect}
        </LoadingButton>
      ) : null}
    </View>
  );
}
