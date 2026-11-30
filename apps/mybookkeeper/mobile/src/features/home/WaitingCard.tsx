import { useGetAttributionReviewQueueQuery } from "@mybookkeeper/api-client/store/attributionApi";
import { useGetIntegrationsQuery } from "@mybookkeeper/api-client/store/integrationsApi";
import { useGetPendingReceiptsQuery } from "@mybookkeeper/api-client/store/rentReceiptsApi";
import { useGetDuplicatesQuery, useGetTransactionReviewCountQuery } from "@mybookkeeper/api-client/store/transactionsApi";
import { HOME_PAYMENT_REVIEW_ARGS, HOME_RECEIPTS_ARGS } from "../../constants/home";
import { gmailConnection, gmailIntegration } from "../integrations/gmailConnection";
import { useDocumentSummaryWithPolling } from "../documents/useDocumentSummaryWithPolling";
import { useCanWrite } from "../workspace/useCanWrite";
import HomeCard from "./HomeCard";
import { waitingFailedMessage } from "./homeDisplay";
import { useRegisterHomeRefetch } from "./useRegisterHomeRefetch";
import WaitingBody from "./WaitingBody";

export default function WaitingCard() {
  const reviewCount = useGetTransactionReviewCountQuery();
  const documents = useDocumentSummaryWithPolling();
  // Only worth a row when there are some: failing to find out is no reason to hold up the rest.
  const duplicates = useGetDuplicatesQuery();
  // A viewer can't send receipts, so they aren't waiting on them.
  const canWrite = useCanWrite();
  const receipts = useGetPendingReceiptsQuery(HOME_RECEIPTS_ARGS, { skip: !canWrite });
  // Matching a payment to a tenant is a write, so a viewer isn't waiting on it either.
  const payments = useGetAttributionReviewQueueQuery(HOME_PAYMENT_REVIEW_ARGS, { skip: !canWrite });

  const paymentCount = canWrite ? payments.data?.pending_count : 0;
  // Like duplicates, only worth a row when there is one. A viewer can't reconnect Gmail, so they aren't waiting on it.
  const integrations = useGetIntegrationsQuery(undefined, { skip: !canWrite });
  const needsReauth = canWrite && gmailConnection(gmailIntegration(integrations.data)) === "reauth";

  const transactionCount = reviewCount.data?.count;
  const documentCount = documents.data?.needs_review;
  const receiptCount = canWrite ? receipts.data?.pending_count : 0;
  const duplicateCount = duplicates.data?.pairs.length ?? 0;
  const failedMessage = waitingFailedMessage({
    transactions: reviewCount.isError && !reviewCount.data,
    documents: documents.isError && !documents.data,
    receipts: canWrite && receipts.isError && !receipts.data,
    payments: canWrite && payments.isError && !payments.data,
  });

  async function retry(): Promise<void> {
    await Promise.all([
      reviewCount.refetch(),
      documents.refetch(),
      duplicates.refetch(),
      canWrite ? payments.refetch() : undefined,
      canWrite ? receipts.refetch() : undefined,
      canWrite ? integrations.refetch() : undefined,
    ]);
  }
  useRegisterHomeRefetch(retry);

  const hasNothingWaiting = transactionCount === 0 && documentCount === 0 && receiptCount === 0 && paymentCount === 0 && duplicateCount === 0 && !needsReauth;
  const isLoading =
    (reviewCount.isLoading && documents.isLoading) ||
    (canWrite && receipts.isLoading && !transactionCount && !documentCount) ||
    (canWrite && payments.isLoading && !transactionCount && !documentCount && !receiptCount) ||
    (duplicates.isLoading && !transactionCount && !documentCount && !receiptCount && !paymentCount);

  return (
    <HomeCard title="Waiting for you">
      <WaitingBody
        documentCount={documentCount}
        duplicateCount={duplicateCount}
        failedMessage={failedMessage}
        isCaughtUp={hasNothingWaiting}
        isLoading={isLoading}
        needsReauth={needsReauth}
        onRetry={retry}
        paymentCount={paymentCount}
        receiptCount={receiptCount}
        transactionCount={transactionCount}
      />
    </HomeCard>
  );
}
