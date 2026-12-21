import { Link } from "react-router-dom";
import { AlertBox } from "@platform/ui";
import LoadErrorAlert from "@/shared/components/ui/LoadErrorAlert";
import ListPagesErrorAlert from "@/shared/components/ui/ListPagesErrorAlert";
import LoadMoreButton from "@/shared/components/ui/LoadMoreButton";
import { pagedListView } from "@/shared/lib/paged-list-view";
import SectionHeader from "@/shared/components/ui/SectionHeader";
import { usePendingReceiptsPages } from "@mybookkeeper/api-client/hooks/usePendingReceiptsPages";
import { useGetReceiptAutoSendQuery } from "@mybookkeeper/api-client/store/rentReceiptsApi";
import { receiptsWaitingLine } from "@mybookkeeper/api-client/utils/receiptsWaitingLine";
import { RECEIPT_GMAIL_STATE_MESSAGES } from "@mybookkeeper/api-client/constants/receiptReadinessMessages";
import { useIsOrgAdmin } from "@/shared/hooks/useOrgRole";
import { PENDING_RECEIPT_MESSAGES } from "@/shared/lib/pending-receipt-messages";
import PendingReceiptsListBody from "@/app/features/receipts/PendingReceiptsListBody";
import PendingReceiptsSkeleton from "@/app/features/receipts/PendingReceiptsSkeleton";
import ReceiptAutoSendCard from "@/app/features/receipts/ReceiptAutoSendCard";

function receiptsSubtitle(total: number, autoSending: boolean): string {
  if (total > 0) {
    return autoSending
      ? `${receiptsWaitingLine(total)} ${PENDING_RECEIPT_MESSAGES.autoSendSubtitle}`
      : receiptsWaitingLine(total);
  }
  return "Rent receipts that have been auto-queued from attributed payments.";
}

export default function PendingReceipts() {
  const pages = usePendingReceiptsPages();
  const { mode, rows } = pagedListView(pages, pages.receipts);
  const { gmailState } = pages;
  const canChangeAutoSend = useIsOrgAdmin();
  const { data: autoSend, isLoading: isLoadingAutoSend, isError: autoSendFailed, isFetching: isFetchingAutoSend, refetch: refetchAutoSend } =
    useGetReceiptAutoSendQuery();
  const autoSending = autoSend?.enabled === true;

  if (mode === "loading" || isLoadingAutoSend) {
    return <PendingReceiptsSkeleton />;
  }

  return (
    <div className="p-4 sm:p-8 space-y-6">
      <SectionHeader
        title="Pending Receipts"
        subtitle={receiptsSubtitle(pages.total, autoSending)}
      />

      {autoSend && (
        <ReceiptAutoSendCard enabled={autoSend.enabled} canChange={canChangeAutoSend} gmailReady={gmailState === "ready"} />
      )}
      {!autoSend && autoSendFailed && (
        <LoadErrorAlert
          message={PENDING_RECEIPT_MESSAGES.autoSendLoadFailed}
          isRetrying={isFetchingAutoSend}
          onRetry={() => void refetchAutoSend()}
        />
      )}

      <ListPagesErrorAlert pages={pages} noun="pending receipts" />

      {gmailState !== "ready" && (
        <AlertBox variant="warning">
          <span data-testid="pending-receipts-gmail-state">
            {RECEIPT_GMAIL_STATE_MESSAGES[gmailState]}{" "}
          </span>
          <Link to="/integrations" className="underline hover:no-underline">
            Open Integrations
          </Link>
        </AlertBox>
      )}

      <PendingReceiptsListBody mode={mode} receipts={rows} canSend={gmailState === "ready"} autoSending={autoSending} />

      {mode === "list" ? (
        <LoadMoreButton hasNextPage={pages.hasNextPage} isFetchingNextPage={pages.isFetchingNextPage} onLoadMore={pages.loadMore} />
      ) : null}
    </div>
  );
}
