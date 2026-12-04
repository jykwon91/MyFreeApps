import { useState } from "react";
import { useListTransactionsQuery } from "@mybookkeeper/api-client/store/transactionsApi";
import { useGetRentLedgerQuery } from "@mybookkeeper/api-client/store/rentLedgerApi";
import DocumentViewer from "@/app/features/documents/DocumentViewer";
import { useCanWrite } from "@/shared/hooks/useOrgRole";
import type { DocumentViewTarget } from "@/shared/types/document/document-view-target";
import { tenantPaymentTotals } from "@mybookkeeper/api-client/utils/tenantPaymentTotals";
import type { RentPayment } from "@mybookkeeper/api-client/types/rent/rent-payment";
import TenantPaymentsSkeleton from "./TenantPaymentsSkeleton";
import TenantPaymentsEmpty from "./TenantPaymentsEmpty";
import TenantPaymentsHeader from "./TenantPaymentsHeader";
import PaymentRow from "./PaymentRow";

export interface TenantPaymentsProps {
  applicantId: string;
}

/**
 * Every payment attributed to this tenant, with its receipt and — for the ones
 * that pay rent — the periods it settled.
 *
 * The rent annotation is read from the ledger rather than recomputed here: a
 * payment's effect depends on every other payment and charge on the account,
 * so the allocation only has one correct home. The list itself stays wider
 * than the ledger's own view, since a deposit is money from this tenant even
 * though it settles no rent. "Total received" counts approved payments only,
 * so a row still awaiting review is listed but not yet added to the total.
 */
export default function TenantPayments({ applicantId }: TenantPaymentsProps) {
  const { data: transactions = [], isLoading } = useListTransactionsQuery(
    { applicant_id: applicantId, transaction_type: "income" },
    { skip: !applicantId },
  );
  const { data: ledger } = useGetRentLedgerQuery(
    { applicantId },
    { skip: !applicantId },
  );
  const [viewing, setViewing] = useState<DocumentViewTarget | null>(null);
  const canWrite = useCanWrite();

  if (isLoading) return <TenantPaymentsSkeleton />;
  if (!transactions.length) return <TenantPaymentsEmpty />;

  const { received } = tenantPaymentTotals(transactions);
  const rentByTransaction = new Map<string, RentPayment>(
    (ledger?.payments ?? []).map((payment) => [payment.transaction_id, payment]),
  );
  const viewingTransaction = viewing
    ? transactions.find((t) => t.id === viewing.transactionId)
    : undefined;

  return (
    <div className="space-y-3">
      <TenantPaymentsHeader total={received} />
      <ul className="divide-y text-sm" data-testid="tenant-payments-list">
        {transactions.map((txn) => (
          <PaymentRow
            key={txn.id}
            transaction={txn}
            rent={rentByTransaction.get(txn.id)}
            applicantId={applicantId}
            canWrite={canWrite}
            onOpenDocument={setViewing}
          />
        ))}
      </ul>
      {viewing ? (
        <DocumentViewer
          documentId={viewing.documentId}
          transaction={viewingTransaction}
          onClose={() => setViewing(null)}
        />
      ) : null}
    </div>
  );
}
