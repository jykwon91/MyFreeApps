import { PLAID_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/plaidMessages";
import type { PlaidItem } from "@mybookkeeper/api-client/types/plaid/plaid-item";
import { LoadingButton, SectionError, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { BANK_CONNECTION_MESSAGES as MESSAGES } from "../../constants/bankConnections";
import type { PlaidLinkFlow } from "../../types/PlaidLinkFlow";
import ConnectedBankRow from "./ConnectedBankRow";
import ConnectedBanksSkeleton from "./ConnectedBanksSkeleton";

interface ConnectedBanksSectionProps {
  items: readonly PlaidItem[] | undefined;
  hasFailed: boolean;
  isRetrying: boolean;
  onRetry: () => Promise<void>;
  /** Connect, Reconnect, Sync now and Disconnect are offered only to someone who may change things; while the role loads, none shows. */
  canWrite: boolean;
  flow: PlaidLinkFlow;
}

/** The banks this person connected through Plaid, and the way to connect another, sync one, reconnect one that needs a sign-in, or disconnect it. */
export default function ConnectedBanksSection({ items, hasFailed, isRetrying, onRetry, canWrite, flow }: ConnectedBanksSectionProps) {
  const { colors, spacing, fontSize } = useTheme();
  const isLinkBusy = flow.starting !== undefined;
  return (
    <View testID="connected-banks-section">
      <Text
        accessibilityRole="header"
        style={{ color: colors.mutedForeground, fontSize: fontSize.sm, fontWeight: "700", paddingHorizontal: spacing.lg, paddingVertical: spacing.sm }}
      >
        {MSG.sectionTitle}
      </Text>
      {!items && !hasFailed ? <ConnectedBanksSkeleton /> : null}
      {hasFailed ? (
        <View style={{ paddingHorizontal: spacing.lg }}>
          <SectionError isRetrying={isRetrying} message={MESSAGES.loadFailed} onRetry={onRetry} retryingLabel={MESSAGES.retrying} retryLabel={MESSAGES.tryAgain} />
        </View>
      ) : null}
      {items && items.length === 0 ? (
        <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm, paddingHorizontal: spacing.lg }}>{MESSAGES.connectHint}</Text>
      ) : null}
      {items && items.length > 0 ? (
        <>
          <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>{MSG.sectionHint}</Text>
          {items.map((item) => (
            <ConnectedBankRow
              canManage={canWrite}
              isLinkBusy={isLinkBusy}
              isReconnecting={flow.starting === item.id}
              item={item}
              key={item.id}
              onOpenLink={flow.begin}
            />
          ))}
        </>
      ) : null}
      {canWrite && (items || hasFailed) ? (
        <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md }}>
          <LoadingButton disabled={isLinkBusy && flow.starting !== null} isLoading={flow.starting === null} loadingText={MSG.connecting} onPress={() => flow.begin(null)}>
            {MSG.connect}
          </LoadingButton>
        </View>
      ) : null}
    </View>
  );
}
