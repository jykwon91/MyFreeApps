import { useCallback, useEffect, useRef, useState } from "react";
import { UseFormRegister, UseFormWatch, UseFormSetValue, FieldErrors } from "react-hook-form";
import { FileText, Loader2 } from "lucide-react";
import { fetchDocumentBlob } from "@/shared/services/documentService";
import { FieldFeedback, fieldFeedbackAria, FormField, LoadingRegion, showError } from "@platform/ui";
import { TRANSACTION_EDIT_MESSAGES as MSG } from "@/shared/lib/transaction-edit-messages";
import { formatTag } from "@/shared/utils/tag";
import { PAYMENT_METHODS, CHANNELS } from "@/shared/lib/constants";
import { DEFAULT_CATEGORY_FOR_TYPE, TRANSACTION_TYPES, TRANSACTION_TYPE_LABELS } from "@mybookkeeper/api-client/constants/transactionTypes";
import { categoriesForType } from "@mybookkeeper/api-client/utils/categoriesForType";
import { showsCapitalImprovement, showsProperty, showsSpendingCategory, showsTaxRelevant } from "@mybookkeeper/api-client/utils/transactionScopeRules";
import type { TransactionType } from "@mybookkeeper/api-client/types/transaction/TransactionType";
import type { Transaction } from "@mybookkeeper/api-client/types/transaction/transaction";
import type { Property } from "@mybookkeeper/api-client/types/property/property";
import type { TransactionFormValues } from "@/shared/types/transaction/transaction-form-values";
import type { DuplicateTransaction } from "@mybookkeeper/api-client/types/transaction/DuplicateTransaction";
import type { SourcePreview } from "@/shared/types/transaction/source-preview";
import PagedSelect from "@/shared/components/ui/PagedSelect";
import Select from "@/shared/components/ui/Select";
import { useVendorSelectOptions } from "@/app/features/vendors/useVendorSelectOptions";
import TransactionDuplicateActions from "@/app/features/transactions/TransactionDuplicateActions";
import { MAX_TAX_RETURN_YEAR, MIN_TAX_RETURN_YEAR } from "@mybookkeeper/api-client/constants/taxReturnYears";
import { scheduleELineLabel } from "@mybookkeeper/api-client/utils/scheduleELineLabel";
import { TRANSACTION_AMOUNT_RULES } from "@/shared/lib/transaction-amount-rules";
import { PROPERTY_SPLIT_LABELS as SPLIT } from "@mybookkeeper/api-client/constants/propertySplitLabels";
import PersonalCategorySelect from "./PersonalCategorySelect";
import SourcePreviewDialog from "./SourcePreviewDialog";
import TransactionAccountFields from "./TransactionAccountFields";
import TransactionScopeSelect from "./TransactionScopeSelect";

export interface TransactionFormProps {
  transaction: Transaction;
  properties: readonly Property[];
  register: UseFormRegister<TransactionFormValues>;
  watch: UseFormWatch<TransactionFormValues>;
  setValue: UseFormSetValue<TransactionFormValues>;
  dirtyFields: Partial<Record<keyof TransactionFormValues, boolean>>;
  errors?: FieldErrors<TransactionFormValues>;
  onSubmit: React.FormEventHandler<HTMLFormElement>;
  dupOther: DuplicateTransaction | null;
  /** How many properties share the transaction; 0 when it isn't split. */
  splitWays?: number;
  onKeepDuplicate?: (keepId: string, deleteIds: string[]) => Promise<void>;
  onDismissDuplicate?: (transactionIds: string[]) => Promise<void>;
}

export default function TransactionForm({
  transaction,
  properties,
  register,
  watch,
  setValue,
  dirtyFields,
  errors,
  onSubmit,
  dupOther,
  splitWays = 0,
  onKeepDuplicate,
  onDismissDuplicate,
}: TransactionFormProps) {
  const [sourcePreview, setSourcePreview] = useState<SourcePreview | null>(null);
  const [isOpeningSource, setIsOpeningSource] = useState(false);
  // The panel remounts per transaction, so a download can finish after it closes.
  const mountedRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const transactionType = watch("transaction_type");
  const transactionScope = watch("transaction_scope");
  const categories = categoriesForType(transactionType);
  const isPersonal = showsSpendingCategory(transactionScope);

  // PR 4.2: vendor rolodex for the "Assign vendor" dropdown, every vendor a page at a time.
  const { pages: vendorPages, mode: vendorsMode, options: vendorOptions } = useVendorSelectOptions(transaction.vendor_id ?? null);

  const revokePreview = useCallback(() => {
    setSourcePreview((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return null;
    });
  }, []);

  useEffect(() => revokePreview, [revokePreview]);

  const handleViewSource = useCallback(async (docId: string) => {
    if (isOpeningSource) return;
    setIsOpeningSource(true);
    try {
      const { url, contentType } = await fetchDocumentBlob(docId);
      if (!mountedRef.current) {
        URL.revokeObjectURL(url);
        return;
      }
      const type = contentType.includes("pdf") ? "pdf" : contentType.startsWith("image/") ? "image" : "other";
      setSourcePreview({ url, type });
    } catch {
      if (mountedRef.current) showError(MSG.couldntOpenSource);
    } finally {
      if (mountedRef.current) setIsOpeningSource(false);
    }
  }, [isOpeningSource]);

  function fieldClass(name: keyof TransactionFormValues): string {
    return dirtyFields[name]
      ? "w-full border-2 border-primary rounded-md px-3 py-2 text-sm ring-1 ring-primary/20"
      : "w-full border rounded-md px-3 py-2 text-sm";
  }

  function selectClass(name: keyof TransactionFormValues): string {
    return dirtyFields[name] ? "w-full border-2 border-primary ring-1 ring-primary/20" : "w-full";
  }

  return (
    <form id="transaction-panel-form" className="flex-1 overflow-y-auto px-5 py-4 space-y-4" onSubmit={onSubmit}>

      {transaction.status === "needs_review" && transaction.review_reason && (
        <div className="rounded-md border border-yellow-200 bg-yellow-50 dark:border-yellow-800 dark:bg-yellow-900/20 px-3 py-2 text-sm text-yellow-800 dark:text-yellow-300">
          {transaction.review_reason}
        </div>
      )}

      {dupOther && onKeepDuplicate && onDismissDuplicate && (
        <TransactionDuplicateActions
          transactionId={transaction.id}
          dupOther={dupOther}
          onKeepDuplicate={onKeepDuplicate}
          onDismissDuplicate={onDismissDuplicate}
        />
      )}

      {transaction.source_file_name && transaction.source_document_id && (
        <div className="flex items-center gap-2 text-sm">
          <FileText size={14} className="text-muted-foreground shrink-0" />
          <button
            type="button"
            onClick={() => handleViewSource(transaction.source_document_id!)}
            aria-disabled={isOpeningSource}
            className="text-primary hover:underline truncate text-left aria-disabled:opacity-60 aria-disabled:cursor-wait"
            aria-label={`Open source document ${transaction.source_file_name}`}
          >
            {transaction.source_file_name}
          </button>
          {isOpeningSource && <Loader2 size={14} className="animate-spin text-muted-foreground shrink-0" aria-hidden="true" />}
          <span className="sr-only" role="status">{isOpeningSource ? MSG.openingSource : ""}</span>
        </div>
      )}

      {sourcePreview && (
        <SourcePreviewDialog preview={sourcePreview} fileName={transaction.source_file_name} onClose={revokePreview} />
      )}

      <FormField label="Date" dirty={!!dirtyFields.transaction_date}>
        {(field) => (
          <input
            type="date"
            {...register("transaction_date")}
            className={fieldClass("transaction_date")}
            {...field}
          />
        )}
      </FormField>

      <FormField label="Tax Year" dirty={!!dirtyFields.tax_year}>
        {(field) => (
          <input
            type="number"
            {...register("tax_year", { valueAsNumber: true })}
            className={fieldClass("tax_year")}
            min={MIN_TAX_RETURN_YEAR}
            max={MAX_TAX_RETURN_YEAR}
            {...field}
          />
        )}
      </FormField>

      <FormField label="Vendor" dirty={!!dirtyFields.vendor}>
        {(field) => (
          <input
            type="text"
            {...register("vendor")}
            className={fieldClass("vendor")}
            {...field}
          />
        )}
      </FormField>

      {/* PR 4.2: link this transaction to a row in the Vendors rolodex.
          The "(none)" option submits ``vendor_id: null`` to detach. */}
      <FormField label="Assign vendor" dirty={!!dirtyFields.vendor_id}>
        {(field) =>
          vendorsMode === "loading" ? (
            <LoadingRegion
              label="Loading vendors…"
              className="h-10 w-full bg-muted/40 rounded-md animate-pulse"
              data-testid="vendor-id-select-skeleton"
            />
          ) : (
            <PagedSelect
              {...register("vendor_id")}
              // Controlled, so a vendor read in after the first render still shows as picked.
              value={watch("vendor_id")}
              className={`border rounded-md px-3 py-2 text-sm ${selectClass("vendor_id")}`}
              data-testid="vendor-id-select"
              emptyLabel="(none)"
              noun="vendors"
              options={vendorOptions}
              pages={vendorPages}
              {...field}
            />
          )
        }
      </FormField>

      <FormField label="Description" dirty={!!dirtyFields.description}>
        {(field) => (
          <textarea
            {...register("description")}
            className={fieldClass("description")}
            rows={2}
            {...field}
          />
        )}
      </FormField>

      <FormField label="Amount" dirty={!!dirtyFields.amount}>
        {(field) => (
          <>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm pointer-events-none">$</span>
              <input
                type="number"
                {...register("amount", TRANSACTION_AMOUNT_RULES)}
                className={`${fieldClass("amount")} pl-7`}
                step="0.01"
                min="0.01"
                {...fieldFeedbackAria({ id: field.id, error: errors?.amount?.message })}
                {...field}
              />
            </div>
            <FieldFeedback id={field.id} error={errors?.amount?.message} />
          </>
        )}
      </FormField>

      <FormField label="Type" dirty={!!dirtyFields.transaction_type}>
        {(field) => (
          <Select
            {...register("transaction_type", {
              onChange: (e: React.ChangeEvent<HTMLSelectElement>) => {
                setValue("category", DEFAULT_CATEGORY_FOR_TYPE[e.target.value as TransactionType], { shouldDirty: true });
              },
            })}
            className={selectClass("transaction_type")}
            {...field}
          >
            {TRANSACTION_TYPES.map((type) => (
              <option key={type} value={type}>{TRANSACTION_TYPE_LABELS[type]}</option>
            ))}
          </Select>
        )}
      </FormField>

      <TransactionAccountFields register={register} watch={watch} selectClass={selectClass} dirtyFields={dirtyFields} />

      <TransactionScopeSelect register={register} value={watch("transaction_scope")} dirty={!!dirtyFields.transaction_scope} />
      {isPersonal ? <PersonalCategorySelect register={register} value={watch("spending_category_id")} dirty={!!dirtyFields.spending_category_id} /> : null}

      <FormField label="Category" dirty={!!dirtyFields.category}>
        {(field) => (
          <Select {...register("category")} className={selectClass("category")}
            {...field}
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>{formatTag(cat)}</option>
            ))}
          </Select>
        )}
      </FormField>

      {showsProperty(transactionScope) ? (
        <>
          <FormField label="Property" dirty={!!dirtyFields.property_id}>
            {(field) => (
              <Select {...register("property_id")} className={selectClass("property_id")}
                {...field}
              >
                <option value="">{splitWays > 0 ? SPLIT.splitAcross(splitWays) : "No property"}</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </Select>
            )}
          </FormField>
          {splitWays > 0 ? <p className="-mt-2 text-xs text-muted-foreground" data-testid="property-split-hint">{SPLIT.propertyHint}</p> : null}
        </>
      ) : null}

      <FormField label="Channel" dirty={!!dirtyFields.channel}>
        {(field) => (
          <Select {...register("channel")} className={selectClass("channel")}
            {...field}
          >
            <option value="">None</option>
            {CHANNELS.map((c) => (
              <option key={c} value={c}>{formatTag(c)}</option>
            ))}
          </Select>
        )}
      </FormField>

      <FormField label="Payment Method" dirty={!!dirtyFields.payment_method}>
        {(field) => (
          <Select {...register("payment_method")} className={selectClass("payment_method")}
            {...field}
          >
            <option value="">None</option>
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>{formatTag(m)}</option>
            ))}
          </Select>
        )}
      </FormField>

      {/* Transfers and personal spending never reach a tax report; the server forces it off. */}
      {showsTaxRelevant(transactionType, transactionScope) && (
        <FormField label="Tax Relevant" group dirty={!!dirtyFields.tax_relevant}>
          <label className={`flex items-center gap-2 text-sm ${dirtyFields.tax_relevant ? "text-primary font-medium" : ""}`}>
            <input
              type="checkbox"
              {...register("tax_relevant")}
              className="cursor-pointer"
            />
            <span>Include in tax reports</span>
          </label>
        </FormField>
      )}

      {showsCapitalImprovement(transactionType, transactionScope) && (
        <FormField label={MSG.capitalImprovement} group dirty={!!dirtyFields.is_capital_improvement}>
          <label className={`flex items-center gap-2 text-sm min-h-[44px] ${dirtyFields.is_capital_improvement ? "text-primary font-medium" : ""}`}>
            <input
              type="checkbox"
              {...register("is_capital_improvement")}
              className="cursor-pointer"
            />
            <span>{MSG.capitalImprovement}</span>
          </label>
          <p className="text-xs text-muted-foreground mt-1">{MSG.capitalImprovementHint}</p>
        </FormField>
      )}

      {transaction.schedule_e_line && (
        <div className="text-xs text-muted-foreground">
          Schedule E: {scheduleELineLabel(transaction.schedule_e_line)}
        </div>
      )}
    </form>
  );
}
