import { PLAID_INVESTMENTS_STATUS_CONSENT_REQUIRED, PLAID_ITEM_STATUS_ACTIVE } from "@mybookkeeper/api-client/constants/plaidItemStatuses";
import { PLAID_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/plaidMessages";
import type { PlaidItem } from "@mybookkeeper/api-client/types/plaid/plaid-item";
import { plaidInvestmentsNote } from "@mybookkeeper/api-client/utils/plaidInvestmentsNote";
import { plaidItemStatusNote } from "@mybookkeeper/api-client/utils/plaidItemStatusNote";
import { ClampedText, LoadingButton, useLargeText, useTheme } from "@platform/mobile";
import { useRef } from "react";
import { Text, View } from "react-native";
import { BANK_CONNECTION_MESSAGES as MESSAGES } from "../../constants/bankConnections";
import { askOnce } from "../../lib/askOnce";
import type { PlaidLinkBeginOptions } from "../../types/PlaidLinkBeginOptions";
import { useConnectedBankActions } from "./useConnectedBankActions";

interface ConnectedBankRowProps {
  item: PlaidItem;
  /** Shown only to someone who may change things: Sync now, Disconnect, and Reconnect or Add investments when they apply. */
  canManage: boolean;
  /** Link is opening or open for this connection. */
  isReconnecting: boolean;
  /** Link is open for something, so no other start is offered. */
  isLinkBusy: boolean;
  onOpenLink: (itemId: string, options?: PlaidLinkBeginOptions) => void;
}

/**
 * One bank connection: its name, how many accounts it brings, its health and its investments. Sync now when it
 * works, Reconnect when the bank wants a sign-in, Add investments when the bank holds some it hasn't shared,
 * and Disconnect, which asks first.
 */
export default function ConnectedBankRow({ item, canManage, isReconnecting, isLinkBusy, onOpenLink }: ConnectedBankRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const isLargeText = useLargeText();
  const { sync, disconnect, isSyncing, isDisconnecting } = useConnectedBankActions(item);
  const asking = useRef(false);
  const bank = item.institution_name ?? MSG.unknownBank;
  const accounts = MSG.accountCount(item.account_count);
  const note = plaidItemStatusNote(item);
  const investmentsNote = plaidInvestmentsNote(item);
  const isActive = item.status === PLAID_ITEM_STATUS_ACTIVE;
  const canAddInvestments = isActive && item.investments_status === PLAID_INVESTMENTS_STATUS_CONSENT_REQUIRED;
  const isWorking = isSyncing || isDisconnecting;
  const buttonStyle = { flex: isLargeText ? undefined : 1 };
  return (
    <View style={{ gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border }} testID="connected-bank-row">
      <View accessible accessibilityLabel={MESSAGES.rowLabel(bank, accounts, [note, investmentsNote].filter(Boolean).join(", "))} style={{ gap: spacing.xs }}>
        <ClampedText numberOfLines={2} style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
          {bank}
        </ClampedText>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{accounts}</Text>
        <Text style={{ fontSize: fontSize.sm, color: isActive ? colors.mutedForeground : colors.destructiveText }} testID="connected-bank-status">
          {note}
        </Text>
        {investmentsNote ? (
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID="connected-bank-investments">
            {investmentsNote}
          </Text>
        ) : null}
      </View>
      {canManage ? (
        <View style={{ flexDirection: isLargeText ? "column" : "row", flexWrap: "wrap", gap: spacing.sm }}>
          {isActive ? (
            <LoadingButton
              accessibilityLabel={MESSAGES.syncLabel(bank)}
              disabled={isDisconnecting}
              isLoading={isSyncing}
              loadingText={MSG.syncing}
              onPress={() => void sync()}
              style={buttonStyle}
              variant="secondary"
            >
              {MSG.syncNow}
            </LoadingButton>
          ) : (
            <LoadingButton
              accessibilityLabel={MESSAGES.reconnectLabel(bank)}
              disabled={(isLinkBusy && !isReconnecting) || isWorking}
              isLoading={isReconnecting}
              loadingText={MSG.connecting}
              onPress={() => onOpenLink(item.id)}
              style={buttonStyle}
              variant="secondary"
            >
              {MSG.reconnect}
            </LoadingButton>
          )}
          {canAddInvestments ? (
            <LoadingButton
              accessibilityLabel={MESSAGES.addInvestmentsLabel(bank)}
              disabled={(isLinkBusy && !isReconnecting) || isWorking}
              isLoading={isReconnecting}
              loadingText={MSG.connecting}
              onPress={() => onOpenLink(item.id, { addInvestments: true })}
              style={buttonStyle}
              variant="secondary"
            >
              {MSG.addInvestments}
            </LoadingButton>
          ) : null}
          <LoadingButton
            accessibilityLabel={MESSAGES.disconnectLabel(bank)}
            disabled={isSyncing || isReconnecting}
            isLoading={isDisconnecting}
            loadingText={MESSAGES.disconnecting}
            onPress={() =>
              askOnce(asking, MSG.disconnectTitle, MSG.disconnectDescription, { text: MSG.disconnect, style: "destructive", onPress: () => void disconnect() })
            }
            style={buttonStyle}
            variant="destructive"
          >
            {MSG.disconnect}
          </LoadingButton>
        </View>
      ) : null}
    </View>
  );
}
