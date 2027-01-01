import { useMemo } from "react";
import { createColumnHelper } from "@tanstack/react-table";
import type { ColumnDef } from "@tanstack/react-table";
import { type AppTableFeatures } from "@/shared/lib/table-features";
import { Trash2, Check, Home, Copy, Loader2 } from "lucide-react";
import { formatCurrency } from "@/shared/utils/currency";
import { formatDate } from "@/shared/utils/date";
import { formatTag } from "@/shared/utils/tag";
import { TAG_COLORS } from "@/shared/lib/constants";
import { APPROVABLE_STATUSES } from "@/shared/lib/transaction-config";
import { SELECTING_ALL_LABEL } from "@/shared/lib/transaction-list-messages";
import type { SelectAllControl } from "@/shared/types/select-all-control";
import type { Transaction } from "@mybookkeeper/api-client/types/transaction/transaction";
import { transactionAccountLabel } from "@mybookkeeper/api-client/utils/transactionAccountLabel";
import { TRANSACTION_ACCOUNT_MESSAGES as ACCOUNT_MSG } from "@mybookkeeper/api-client/constants/transactionAccountMessages";
import { Button, RowPrimaryAction } from "@platform/ui";
import Badge from "@/shared/components/ui/Badge";
import TransactionStatusBadge from "@/app/features/transactions/TransactionStatusBadge";
import TransactionTypeBadge from "@/app/features/transactions/TransactionTypeBadge";
import CapitalImprovementBadge from "@/app/features/transactions/CapitalImprovementBadge";
import SplitWaysBadge from "@/app/features/transactions/SplitWaysBadge";
import { isSplit, splitDetail } from "@mybookkeeper/api-client/utils/propertySplit";
import { isFiledForApproval, toSelectionRef } from "@mybookkeeper/api-client/utils/transactionSelectionRef";
import TransactionRowCheckbox from "@/app/features/transactions/TransactionRowCheckbox";
import IndeterminateCheckbox from "@/shared/components/ui/IndeterminateCheckbox";

interface ColumnActions {
  /** Opens a transaction for editing; its vendor is the button that does it. */
  onOpen: (transaction: Transaction) => void;
  onDelete: (id: string) => void;
  onApprove: (id: string) => void;
  busyId: string | null;
  duplicateIds?: Set<string>;
  canWrite?: boolean;
  /** The header checkbox ticks every row the filters match, on every page, which the server is asked for. */
  selectAll: SelectAllControl;
  onToggleRow: (id: string, extendRange: boolean) => void;
}

const columnHelper = createColumnHelper<AppTableFeatures, Transaction>();

export function useTransactionColumns(
  propertyMap: ReadonlyMap<string, string>,
  accountMap: ReadonlyMap<string, string>,
  actions: ColumnActions,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): ColumnDef<AppTableFeatures, Transaction, any>[] {
  const { onOpen, onDelete, onApprove, busyId, duplicateIds, canWrite = true, selectAll, onToggleRow } = actions;

  return useMemo(() => [
    columnHelper.display({
      id: "select",
      enableSorting: false,
      header: () =>
        selectAll.isLoading ? (
          <Loader2 className="h-4 w-4 animate-spin" role="status" aria-label={SELECTING_ALL_LABEL} />
        ) : (
          <label className="flex min-h-[44px] cursor-pointer items-center">
            <IndeterminateCheckbox
              checked={selectAll.checked}
              className="h-5 w-5 cursor-pointer"
              indeterminate={selectAll.indeterminate}
              onChange={selectAll.onToggle}
              onClick={(e) => e.stopPropagation()}
              aria-label="Select all transactions"
            />
          </label>
        ),
      cell: ({ row }) => (
        <TransactionRowCheckbox
          checked={row.getIsSelected()}
          label={`Select ${row.original.vendor ?? "transaction"}`}
          onToggle={(extendRange) => onToggleRow(row.original.id, extendRange)}
        />
      ),
    }),
    columnHelper.accessor("status", {
      header: () => <span title="Approved = included in reports. Pending = not reviewed. Needs Review = I wasn't confident in the category.">Status</span>,
      cell: ({ getValue, row }) => (
        <div className="flex items-center gap-1.5">
          <TransactionStatusBadge status={getValue()} />
          {duplicateIds?.has(row.original.id) && (
            <span className="inline-flex items-center gap-0.5 text-xs px-1.5 py-0.5 rounded bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400" title="Possible duplicate">
              <Copy size={10} />
            </span>
          )}
        </div>
      ),
    }),
    columnHelper.accessor("transaction_date", {
      header: "Date",
      cell: ({ getValue }) => <span className="text-muted-foreground">{formatDate(getValue())}</span>,
    }),
    columnHelper.accessor("vendor", {
      header: "Vendor",
      cell: ({ getValue, row }) => {
        const vendor = getValue() ?? "\u2014";
        const source = row.original.external_source;
        const pending = row.original.is_pending;
        return (
          <div className="flex items-center gap-1.5">
            {source === "airbnb" ? (
              <span title="Airbnb"><Home size={13} className="text-rose-500 shrink-0" /></span>
            ) : null}
            <RowPrimaryAction
              onActivate={() => onOpen(row.original)}
              aria-label={`Open ${getValue() ?? "transaction"}`}
            >
              {vendor}
            </RowPrimaryAction>
            {pending ? <Badge label="Pending" color="gray" /> : null}
          </div>
        );
      },
    }),
    columnHelper.accessor("amount", {
      header: () => <span className="block text-right">Amount</span>,
      cell: ({ getValue, row }) => {
        const isIncome = row.original.transaction_type === "income";
        return (
          <span className={`block text-right font-medium ${isIncome ? "text-green-600" : ""}`}>
            {isIncome ? "+" : ""}{formatCurrency(getValue())}
          </span>
        );
      },
    }),
    columnHelper.accessor("transaction_type", {
      header: "Type",
      cell: ({ getValue }) => <TransactionTypeBadge type={getValue()} />,
    }),
    columnHelper.accessor("category", {
      header: "Category",
      cell: ({ getValue, row }) => {
        const cat = getValue();
        const color = TAG_COLORS[cat] ?? "#94a3b8";
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="rounded px-1.5 py-0.5 text-[10px] font-medium text-white"
              style={{ backgroundColor: color }}
            >
              {formatTag(cat)}
            </span>
            {row.original.is_capital_improvement ? <CapitalImprovementBadge /> : null}
          </div>
        );
      },
    }),
    columnHelper.accessor("property_id", {
      header: "Property",
      cell: ({ row, getValue }) => (isSplit(row.original)
        ? <SplitWaysBadge ways={row.original.property_splits.length} detail={splitDetail(row.original.property_splits, propertyMap)} />
        : <span className="text-muted-foreground">{getValue() ? (propertyMap.get(getValue()!) ?? "\u2014") : "\u2014"}</span>),
    }),
    columnHelper.accessor("account_id", {
      header: "Account",
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {transactionAccountLabel(row.original, accountMap, ACCOUNT_MSG.unknown) ?? "\u2014"}
        </span>
      ),
    }),
    columnHelper.accessor("tax_relevant", {
      header: () => <span title="Whether this transaction is included in your Tax Report. Set automatically based on category.">Tax</span>,
      cell: ({ getValue }) => (getValue() ? "Yes" : "No"),
    }),
    columnHelper.display({
      id: "actions",
      enableSorting: false,
      header: () => null,
      cell: ({ row }) => {
        const isApprovable = APPROVABLE_STATUSES.includes(row.original.status);
        if (!canWrite) return null;
        return (
          <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
            {isApprovable && isFiledForApproval(toSelectionRef(row.original)) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onApprove(row.original.id)}
                disabled={busyId === row.original.id}
                title="Approve"
                className="p-1.5 text-green-600 hover:text-green-700"
              >
                <Check size={14} />
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onDelete(row.original.id)}
              disabled={busyId === row.original.id}
              title="Delete"
              className="p-1.5 text-destructive hover:text-destructive"
            >
              <Trash2 size={14} />
            </Button>
          </div>
        );
      },
    }),
  ], [propertyMap, accountMap, onOpen, busyId, onDelete, onApprove, duplicateIds, canWrite, selectAll, onToggleRow]);
}
