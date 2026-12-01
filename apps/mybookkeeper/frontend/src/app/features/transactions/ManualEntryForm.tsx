import { useForm } from "react-hook-form";
import { format } from "date-fns";
import { taxYearOf } from "@mybookkeeper/api-client/utils/transactionTaxYear";
import { formatTag } from "@/shared/utils/tag";
import { PAYMENT_METHODS, CHANNELS } from "@/shared/lib/constants";
import { DEFAULT_CATEGORY_FOR_TYPE, TRANSACTION_TYPES, TRANSACTION_TYPE_LABELS } from "@mybookkeeper/api-client/constants/transactionTypes";
import { categoriesForType } from "@mybookkeeper/api-client/utils/categoriesForType";
import { propertyFor, showsProperty, showsSpendingCategory, showsTaxRelevant, spendingCategoryFor, taxRelevantFor } from "@mybookkeeper/api-client/utils/transactionScopeRules";
import type { TransactionType } from "@mybookkeeper/api-client/types/transaction/TransactionType";
import type { Property } from "@mybookkeeper/api-client/types/property/property";
import type { Transaction } from "@mybookkeeper/api-client/types/transaction/transaction";
import type { TransactionFormValues } from "@/shared/types/transaction/transaction-form-values";
import { FieldFeedback, fieldFeedbackAria, FormField, LoadingButton, Panel, PanelTitle } from "@platform/ui";
import Select from "@/shared/components/ui/Select";
import { useCreateTransactionMutation } from "@mybookkeeper/api-client/store/transactionsApi";
import { moneyInputError } from "@mybookkeeper/api-client/utils/moneyInputError";
import { rejectedWriteDetail } from "@mybookkeeper/api-client/utils/rejectedWriteDetail";
import { TRANSACTION_AMOUNT_RULES } from "@/shared/lib/transaction-amount-rules";
import { NUMBER_INPUT_DECIMAL_SEPARATOR } from "@platform/ui/constants/number-input-decimal-separator";
import PersonalCategorySelect from "./PersonalCategorySelect";
import TransactionAccountFields from "./TransactionAccountFields";
import TransactionScopeSelect from "./TransactionScopeSelect";

export interface ManualEntryFormProps {
  properties: readonly Property[];
  onClose: () => void;
  onSuccess: () => void;
  onError?: (message: string) => void;
}

function buildDefaults(): TransactionFormValues {
  const today = format(new Date(), "yyyy-MM-dd");
  return {
    transaction_date: today,
    tax_year: taxYearOf(today),
    vendor: "",
    // PR 4.2: vendor_id dropdown lives only on the edit panel; manual entry
    // defaults to no rolodex link. Hosts can attach a vendor afterwards.
    vendor_id: "",
    description: "",
    amount: "",
    transaction_type: "expense",
    category: "maintenance",
    property_id: "",
    tax_relevant: false,
    is_capital_improvement: false,
    channel: "",
    payment_method: "",
    account_id: "",
    transfer_to_account_id: "",
    transaction_scope: "rental",
    spending_category_id: "",
  };
}

export default function ManualEntryForm({ properties, onClose, onSuccess, onError }: ManualEntryFormProps) {
  const [createTransaction, { isLoading }] = useCreateTransactionMutation();

  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm<TransactionFormValues>({
    defaultValues: buildDefaults(),
    // A bad amount is named as soon as the field is left, not only once Create is pressed.
    mode: "onTouched",
  });

  const transactionType = watch("transaction_type");
  const transactionScope = watch("transaction_scope");
  const amount = watch("amount");
  const transactionDate = watch("transaction_date");
  const category = watch("category");

  const categories = categoriesForType(transactionType);
  const isTransfer = transactionType === "transfer";
  const isPersonal = showsSpendingCategory(transactionScope);
  const isValid = moneyInputError(amount, NUMBER_INPUT_DECIMAL_SEPARATOR) === undefined && transactionDate && category;

  async function onSubmit(data: TransactionFormValues) {
    try {
      await createTransaction({
        transaction_date: data.transaction_date,
        tax_year: data.tax_year,
        vendor: data.vendor || null,
        description: data.description || null,
        amount: data.amount,
        transaction_type: data.transaction_type,
        category: data.category,
        property_id: propertyFor(data.transaction_scope, data.property_id),
        tax_relevant: taxRelevantFor(data.transaction_type, data.transaction_scope, data.tax_relevant),
        account_id: data.account_id || null,
        transfer_to_account_id: isTransfer ? data.transfer_to_account_id || null : null,
        channel: data.channel || null,
        payment_method: data.payment_method || null,
        is_manual: true,
        transaction_scope: data.transaction_scope,
        spending_category_id: spendingCategoryFor(data.transaction_scope, data.spending_category_id),
      } as Partial<Transaction>).unwrap();

      onSuccess();
    } catch (err) {
      onError?.(rejectedWriteDetail(err, "Failed to create transaction"));
    }
  }

  return (
    <Panel position="right" onClose={onClose}>
      <div className="flex items-center justify-between px-5 py-4 border-b">
        <PanelTitle asChild>
          <h2 className="font-semibold">New Transaction</h2>
        </PanelTitle>
        <button onClick={onClose} className="text-muted-foreground hover:text-foreground text-sm">Cancel</button>
      </div>

      <form id="manual-entry-form" onSubmit={handleSubmit(onSubmit)} className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
        <FormField label="Date" required>
          {(field) => (
            <input
              type="date"
              {...register("transaction_date", {
                onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
                  if (e.target.value) {
                    setValue("tax_year", taxYearOf(e.target.value));
                  }
                },
              })}
              className="w-full border rounded-md px-3 py-2 text-sm"
              required
              {...field}
            />
          )}
        </FormField>

        <FormField label="Type" required>
          {(field) => (
            <Select
              {...register("transaction_type", {
                onChange: (e: React.ChangeEvent<HTMLSelectElement>) => {
                  setValue("category", DEFAULT_CATEGORY_FOR_TYPE[e.target.value as TransactionType]);
                },
              })}
              className="w-full"
              {...field}
            >
              {TRANSACTION_TYPES.map((type) => (
                <option key={type} value={type}>{TRANSACTION_TYPE_LABELS[type]}</option>
              ))}
            </Select>
          )}
        </FormField>

        <TransactionAccountFields register={register} watch={watch} />

        <TransactionScopeSelect register={register} value={transactionScope} dirty={false} />
        {isPersonal ? <PersonalCategorySelect register={register} value={watch("spending_category_id")} dirty={false} /> : null}

        <FormField label="Amount" required>
          {(field) => (
            <>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm pointer-events-none">$</span>
                <input
                  type="number"
                  {...register("amount", TRANSACTION_AMOUNT_RULES)}
                  className="w-full border rounded-md pl-7 pr-3 py-2 text-sm"
                  placeholder="0.00"
                  step="0.01"
                  min="0.01"
                  required
                  {...fieldFeedbackAria({ id: field.id, error: errors.amount?.message })}
                  {...field}
                />
              </div>
              <FieldFeedback id={field.id} error={errors.amount?.message} />
            </>
          )}
        </FormField>

        <FormField label="Vendor">
          {(field) => (
            <input
              type="text"
              {...register("vendor")}
              className="w-full border rounded-md px-3 py-2 text-sm"
              placeholder="e.g. Home Depot"
              {...field}
            />
          )}
        </FormField>

        <FormField label="Description">
          {(field) => (
            <textarea
              {...register("description")}
              className="w-full border rounded-md px-3 py-2 text-sm"
              rows={2}
              placeholder="Optional details"
              {...field}
            />
          )}
        </FormField>

        <FormField label="Category" required>
          {(field) => (
            <Select {...register("category")} className="w-full"
              {...field}
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>{formatTag(cat)}</option>
              ))}
            </Select>
          )}
        </FormField>

        {showsProperty(transactionScope) ? (
          <FormField label="Property">
            {(field) => (
              <Select {...register("property_id")} className="w-full"
                {...field}
              >
                <option value="">No property</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </Select>
            )}
          </FormField>
        ) : null}

        <FormField label="Channel">
          {(field) => (
            <Select {...register("channel")} className="w-full"
              {...field}
            >
              <option value="">None</option>
              {CHANNELS.map((c) => (
                <option key={c} value={c}>{formatTag(c)}</option>
              ))}
            </Select>
          )}
        </FormField>

        <FormField label="Payment Method">
          {(field) => (
            <Select {...register("payment_method")} className="w-full"
              {...field}
            >
              <option value="">None</option>
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>{formatTag(m)}</option>
              ))}
            </Select>
          )}
        </FormField>

        {/* Transfers and personal spending never reach a tax report. */}
        {showsTaxRelevant(transactionType, transactionScope) && (
          <FormField label="Tax Relevant" group>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                {...register("tax_relevant")}
                className="cursor-pointer"
              />
              <span>Include in tax reports</span>
            </label>
          </FormField>
        )}
      </form>

      <div className="flex items-center justify-end gap-2 px-5 py-4 border-t">
        <button type="button" onClick={onClose} className="text-sm text-muted-foreground hover:text-foreground">
          Cancel
        </button>
        <LoadingButton
          type="submit"
          form="manual-entry-form"
          size="sm"
          variant="primary"
          isLoading={isLoading}
          loadingText="Creating..."
          disabled={!isValid}
        >
          Create Transaction
        </LoadingButton>
      </div>
    </Panel>
  );
}
