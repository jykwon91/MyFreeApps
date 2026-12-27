import { useGetPropertiesQuery } from "@mybookkeeper/api-client/store/propertiesApi";
import { DEFAULT_CATEGORY_FOR_TYPE } from "@mybookkeeper/api-client/constants/transactionTypes";
import { useUpdateTransactionMutation } from "@mybookkeeper/api-client/store/transactionsApi";
import { TAX_YEAR_CHOICE } from "@mybookkeeper/api-client/constants/taxYearChange";
import type { Transaction } from "@mybookkeeper/api-client/types/transaction/transaction";
import type { TransactionType } from "@mybookkeeper/api-client/types/transaction/TransactionType";
import { needsPropertyToApprove, showsCapitalImprovement, showsProperty, showsTaxRelevant } from "@mybookkeeper/api-client/utils/transactionScopeRules";
import { otherTaxYear } from "@mybookkeeper/api-client/utils/transactionTaxYear";
import { isSplit } from "@mybookkeeper/api-client/utils/propertySplit";
import { Banner, deviceDecimalSeparator, FIELD_PRESETS, FormField, goBackOr, KeyboardAwareScroll, LoadingButton, OptionSheet, PickerField, SegmentedControl, SwitchRow, useConfirmLeave, useFieldChain, useTheme, useToast, askChoice } from "@platform/mobile";
import { useEffect, useRef, useState } from "react";
import { Text } from "react-native";
import { CHANNEL_OPTIONS, PAYMENT_METHOD_CHOICES } from "../../constants/transactionCreateOptions";
import { PICKER_LOAD_MESSAGES } from "../../constants/pickerLoad";
import { NONE_OPTION_VALUE, TRANSACTION_EDIT_SHEET, TRANSACTION_SAVE_ACTION } from "../../constants/transactionEdit";
import { SAVED_VENDOR_MESSAGES, TRANSACTION_FIELD_LABELS as LABELS, TRANSACTION_SHEET_TITLES } from "../../constants/transactionFieldLabels";
import { TRANSACTION_TYPES } from "../../constants/transactionFilters";
import { pickerLoadError } from "../../lib/pickerLoadError";
import type { TransactionEditSheet } from "../../types/TransactionEditSheet";
import type { TransactionEditValues } from "../../types/TransactionEditValues";
import type { TransactionSaveAction } from "../../types/TransactionSaveAction";
import type { TransactionSheetConfig } from "../../types/TransactionSheetConfig";
import { useFilePayeeLikeThis } from "../vendorRules/useFilePayeeLikeThis";
import { useIsAdmin } from "../workspace/useIsAdmin";
import PagedChoicesFooter from "../shell/PagedChoicesFooter";
import PeriodDateRow from "../shell/PeriodDateRow";
import { useVendorChoices } from "../vendors/useVendorChoices";
import { confirmTaxYearChange } from "./confirmTaxYearChange";
import { savedVendorChoices, savedVendorLabel } from "./savedVendor";
import { choiceLabel, fromChoice } from "./transactionCreateValues";
import { PROPERTY_SPLIT_LABELS } from "@mybookkeeper/api-client/constants/propertySplitLabels";
import { categoryLabel, isReviewable, keepsSplit, propertyLabel } from "./transactionDisplay";
import { amountError, categoryChoices, categoryFitsType, changedFields, selectableProperties, taxYearError, toEditValues } from "./transactionEditValues";
import { othersUpdatedSentence, saveFailureMessage } from "./transactionMessages";
import TransactionAccountFields from "./TransactionAccountFields";
import TransactionScopeFields from "./TransactionScopeFields";
import { useTransactionScopeSheets } from "./useTransactionScopeSheets";
import { canFilePayeeLikeThis } from "@mybookkeeper/api-client/utils/canFilePayeeLikeThis";
import { PAYEE_RULE_MESSAGES } from "@mybookkeeper/api-client/constants/payeeRuleMessages";
import { isCancelledRequest } from "@platform/core/utils/isCancelledRequest";

export default function TransactionEditForm({ original }: { original: Transaction }) {
  const { colors, spacing, fontSize } = useTheme();
  const { showToast } = useToast();
  const { data: loadedProperties, error: propertiesError, refetch: refetchProperties } = useGetPropertiesQuery();
  const properties = loadedProperties ?? [];
  const vendorChoices = useVendorChoices(original.vendor_id);
  const { vendors, hasData: vendorsLoaded, error: vendorsError, isLoading: vendorsLoading, refetch: refetchVendors } = vendorChoices;
  const vendorsFailed = !vendorsLoaded && Boolean(vendorsError);
  const [updateTransaction, { isLoading: isSaving }] = useUpdateTransactionMutation();
  const payeeRule = useFilePayeeLikeThis();
  const isAdmin = useIsAdmin();
  const [alwaysFileLikeThis, setAlwaysFileLikeThis] = useState(false);
  const [decimalSeparator] = useState(deviceDecimalSeparator);
  const [values, setValues] = useState<TransactionEditValues>(() => toEditValues(original, decimalSeparator));
  const [showProblems, setShowProblems] = useState(false);
  const [openSheet, setOpenSheet] = useState<TransactionEditSheet | null>(null);
  const [savingAction, setSavingAction] = useState<TransactionSaveAction | null>(null);
  const [categoryWasReset, setCategoryWasReset] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [isDateOpen, setIsDateOpen] = useState(false);
  const fields = useFieldChain(["taxYear", "vendor", "amount", "description"]);

  const changes = changedFields(values, original, decimalSeparator);
  const isDirty = Object.keys(changes).length > 0;
  const reviewable = isReviewable(original.status);
  const vendor = values.vendor.trim();
  const amountProblem = showProblems ? amountError(values, original, decimalSeparator) : undefined;
  const taxYearProblem = showProblems ? taxYearError(values, original) : undefined;

  const showPayeeRuleOption = isAdmin && canFilePayeeLikeThis(original.vendor, original.transaction_type);
  const wantsPayeeRule = showPayeeRuleOption && alwaysFileLikeThis;
  const isSavingAnything = isSaving || savingAction !== null || payeeRule.isBusy;
  const locked = isSavingAnything || isLeaving;
  // A second tap lands before the first one's state has rendered, so the buttons' disabled state can't stop it.
  const isSaveRunning = useRef(false);

  // While saving, going back stays on the form: the row may already be saved, so "discard" would be wrong, and the questions that follow belong here.
  useConfirmLeave((isDirty || isSavingAnything) && !isLeaving, (leave) => {
    if (isSavingAnything) return;
    askChoice("Discard your changes?", "I haven't saved them yet.", [
      { text: "Keep editing", style: "cancel" },
      { text: "Discard", style: "destructive", onPress: leave },
    ]);
  });

  // Leaving has to wait a render, or the discard prompt still sees the unsaved changes.
  useEffect(() => {
    if (isLeaving) goBackOr("/money");
  }, [isLeaving]);

  function update(change: Partial<TransactionEditValues>): void {
    setValues((current) => ({ ...current, ...change }));
  }

  function changeType(type: TransactionType): void {
    // Going back to the row's own type restores its category: otherwise two taps
    // would save a category nobody chose, and that teaches a vendor rule.
    const category = type === original.transaction_type ? original.category : values.category;
    const fits = type === original.transaction_type || categoryFitsType(type, category);
    setCategoryWasReset(!fits);
    update({ type, category: fits ? category : DEFAULT_CATEGORY_FOR_TYPE[type] });
  }

  async function save(approve: boolean): Promise<void> {
    if (isSaveRunning.current) return;
    isSaveRunning.current = true;
    try {
      await saveOnce(approve);
    } finally {
      isSaveRunning.current = false;
    }
  }

  async function saveOnce(approve: boolean): Promise<void> {
    if (amountError(values, original, decimalSeparator) || taxYearError(values, original)) {
      setShowProblems(true);
      return;
    }
    const approval: Partial<Transaction> = approve ? { ...changes, status: "approved" } : changes;
    if (Object.keys(approval).length === 0 && !wantsPayeeRule) {
      setIsLeaving(true);
      return;
    }
    // A tax year typed in is already the answer, so only a new date alone asks which year it files under.
    const newTaxYear = changes.transaction_date && changes.tax_year === undefined ? otherTaxYear(changes.transaction_date, original) : null;
    const choice = newTaxYear === null ? TAX_YEAR_CHOICE.keep : await confirmTaxYearChange(original.tax_year, newTaxYear);
    if (choice === TAX_YEAR_CHOICE.cancel) return;
    const data: Partial<Transaction> = choice === TAX_YEAR_CHOICE.move && newTaxYear !== null ? { ...approval, tax_year: newTaxYear } : approval;
    setSavingAction(approve ? TRANSACTION_SAVE_ACTION.approve : TRANSACTION_SAVE_ACTION.save);
    try {
      const result = Object.keys(data).length > 0 ? await updateTransaction({ id: original.id, data }).unwrap() : null;
      if (result) {
        // The payee rule's own message says what it learned.
        const learned = changes.category && vendor && !wantsPayeeRule ? ` I'll file ${vendor} under ${categoryLabel(values.category)} from now on.` : "";
        showToast(`Saved.${learned}${othersUpdatedSentence(result, vendor || null)}`);
      }
      if (wantsPayeeRule) await payeeRule.fileLikeThis(result ?? original);
      setIsLeaving(true);
    } catch (error) {
      if (isCancelledRequest(error)) return;
      showToast(saveFailureMessage(error), "error");
    } finally {
      setSavingAction(null);
    }
  }

  const stillSplit = keepsSplit(original, values.propertyId);
  // The scope as edited: re-scoping to personal here is enough to approve without a property.
  const lacksPropertyToApprove = needsPropertyToApprove(values.scope) && !values.propertyId && !stillSplit;
  const splitLabel = isSplit(original) ? PROPERTY_SPLIT_LABELS.splitAcross(original.property_splits.length) : null;
  const scopeSheets = useTransactionScopeSheets(values.scope, values.spendingCategoryId, update);
  const sheets: Record<TransactionEditSheet, TransactionSheetConfig> = {
    scope: scopeSheets.scope,
    spendingCategory: scopeSheets.spendingCategory,
    category: {
      options: categoryChoices(values.type, values.category).map((category) => ({ value: category, label: categoryLabel(category) })),
      value: values.category,
      apply: (category) => {
        setCategoryWasReset(false);
        update({ category });
      },
    },
    property: {
      // Until the properties are here, "No property" would be the only row, and picking it would drop the one this row has.
      options: loadedProperties
        ? [
            { value: NONE_OPTION_VALUE, label: splitLabel ?? "No property" },
            ...selectableProperties(properties, original.property_id).map((property) => ({ value: property.id, label: property.name })),
          ]
        : [],
      emptyText: PICKER_LOAD_MESSAGES.propertiesLoading,
      loadError: pickerLoadError({ hasLoaded: loadedProperties !== undefined, error: propertiesError, refetch: refetchProperties }, PICKER_LOAD_MESSAGES.propertiesFailed),
      value: values.propertyId ?? NONE_OPTION_VALUE,
      apply: (propertyId) => update({ propertyId: fromChoice(propertyId) || null }),
    },
    savedVendor: {
      options: savedVendorChoices(vendors, !(vendorsFailed && values.vendorId !== null)),
      loadError: pickerLoadError({ hasLoaded: vendorsLoaded, error: vendorsError, refetch: refetchVendors }, SAVED_VENDOR_MESSAGES.loadFailed),
      footer: <PagedChoicesFooter choices={vendorChoices} loadingLabel={PICKER_LOAD_MESSAGES.loadingMoreVendors} />,
      onEndReached: vendorChoices.loadMoreIfAny,
      value: values.vendorId ?? NONE_OPTION_VALUE,
      apply: (vendorId) => update({ vendorId: fromChoice(vendorId) || null }),
      description: SAVED_VENDOR_MESSAGES.sheetDescription,
    },
    channel: {
      options: CHANNEL_OPTIONS,
      value: values.channel || NONE_OPTION_VALUE,
      apply: (channel) => update({ channel: fromChoice(channel) }),
    },
    paymentMethod: {
      options: PAYMENT_METHOD_CHOICES,
      value: values.paymentMethod || NONE_OPTION_VALUE,
      apply: (paymentMethod) => update({ paymentMethod: fromChoice(paymentMethod) }),
    },
  };
  const sheet = openSheet ? sheets[openSheet] : null;
  const categoryHint = categoryWasReset
    ? `I changed the category to ${categoryLabel(values.category)}. Change it if that's wrong.`
    : changes.category && vendor
      ? `I'll remember this for ${vendor} and fix other ${vendor} transactions that had the old category.`
      : undefined;
  const propertyHint =
    changes.property_id && vendor && original.address
      ? `I'll move other ${vendor} transactions at this address too.`
      : splitLabel ? PROPERTY_SPLIT_LABELS.propertyHint : undefined;

  return (
    <>
      <KeyboardAwareScroll
        contentContainerStyle={{ gap: spacing.lg, padding: spacing.lg }}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
      >
        {original.status === "approved" ? <Banner message="This one is approved, so changes show up in your totals right away." /> : null}
        <PeriodDateRow isOpen={isDateOpen} label="Date" onChange={(date) => update({ date })} onToggle={() => setIsDateOpen((open) => !open)} value={values.date} />
        <FormField
          {...FIELD_PRESETS.wholeNumber}
          {...fields.field("taxYear")}
          error={taxYearProblem}
          label={LABELS.taxYear}
          maxLength={4}
          onChangeText={(taxYear) => update({ taxYear })}
          value={values.taxYear}
        />
        <FormField {...fields.field("vendor")} label="Vendor" onChangeText={(vendorText) => update({ vendor: vendorText })} value={values.vendor} />
        <PickerField
          disabled={vendorsLoading}
          label={LABELS.savedVendor}
          onPress={() => setOpenSheet(TRANSACTION_EDIT_SHEET.savedVendor)}
          valueLabel={vendorsLoading ? SAVED_VENDOR_MESSAGES.loading : savedVendorLabel(values.vendorId, vendors)}
        />
        <FormField
          {...FIELD_PRESETS.decimal}
          {...fields.field("amount")}
          error={amountProblem}
          label="Amount (USD)"
          onChangeText={(amount) => update({ amount })}
          value={values.amount}
        />
        <SegmentedControl accessibilityLabel="Type" onChange={changeType} segments={TRANSACTION_TYPES} value={values.type} />
        <TransactionScopeFields onOpenSheet={setOpenSheet} scope={values.scope} spendingCategoryLabel={scopeSheets.spendingCategoryLabel} />
        <PickerField hint={categoryHint} label="Category" onPress={() => setOpenSheet(TRANSACTION_EDIT_SHEET.category)} valueLabel={categoryLabel(values.category)} />
        {showsProperty(values.scope) ? (
          <PickerField hint={propertyHint} label="Property" onPress={() => setOpenSheet(TRANSACTION_EDIT_SHEET.property)} valueLabel={stillSplit && splitLabel ? splitLabel : propertyLabel(values.propertyId, properties)} />
        ) : null}
        <TransactionAccountFields accountId={values.accountId} isTransfer={values.type === "transfer"} onChange={update} transferToAccountId={values.transferToAccountId} />
        <FormField
          {...fields.target("description")}
          label="Description"
          multiline
          onChangeText={(description) => update({ description })}
          value={values.description}
        />
        <PickerField label={LABELS.channel} onPress={() => setOpenSheet(TRANSACTION_EDIT_SHEET.channel)} valueLabel={choiceLabel(CHANNEL_OPTIONS, values.channel)} />
        <PickerField
          label={LABELS.paymentMethod}
          onPress={() => setOpenSheet(TRANSACTION_EDIT_SHEET.paymentMethod)}
          valueLabel={choiceLabel(PAYMENT_METHOD_CHOICES, values.paymentMethod)}
        />
        {showsTaxRelevant(values.type, values.scope) ? (
          <SwitchRow label={LABELS.taxRelevant} onValueChange={(taxRelevant) => update({ taxRelevant })} value={values.taxRelevant} />
        ) : null}

        {showsCapitalImprovement(values.type, values.scope) ? (
          <SwitchRow
            label={LABELS.capitalImprovement}
            note={LABELS.capitalImprovementNote}
            onValueChange={(isCapitalImprovement) => update({ isCapitalImprovement })}
            value={values.isCapitalImprovement}
          />
        ) : null}

        {showPayeeRuleOption ? (
          <SwitchRow
            disabled={locked}
            label={PAYEE_RULE_MESSAGES.alwaysFileLabel}
            note={PAYEE_RULE_MESSAGES.alwaysFileHint}
            onValueChange={setAlwaysFileLikeThis}
            value={alwaysFileLikeThis}
          />
        ) : null}

        {reviewable ? (
          <>
            {lacksPropertyToApprove ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>Choose a property to approve.</Text> : null}
            <LoadingButton
              disabled={lacksPropertyToApprove || locked}
              isLoading={savingAction === TRANSACTION_SAVE_ACTION.approve}
              loadingText="Saving…"
              onPress={() => save(true)}
            >
              Save and approve
            </LoadingButton>
            <LoadingButton
              disabled={locked}
              isLoading={savingAction === TRANSACTION_SAVE_ACTION.save}
              loadingText="Saving…"
              onPress={() => save(false)}
              variant="ghost"
            >
              Save without approving
            </LoadingButton>
          </>
        ) : (
          <LoadingButton disabled={locked} isLoading={savingAction === TRANSACTION_SAVE_ACTION.save} loadingText="Saving…" onPress={() => save(false)}>
            Save
          </LoadingButton>
        )}
      </KeyboardAwareScroll>

      <OptionSheet
        description={sheet?.description}
        emptyText={sheet?.emptyText}
        isOpen={sheet !== null}
        loadError={sheet?.loadError}
        footer={sheet?.footer}
        onClose={() => setOpenSheet(null)}
        onEndReached={sheet?.onEndReached}
        onSelect={(value) => {
          sheet?.apply(value);
          setOpenSheet(null);
        }}
        options={sheet?.options ?? []}
        title={openSheet ? TRANSACTION_SHEET_TITLES[openSheet] : ""}
        value={sheet?.value ?? null}
      />
    </>
  );
}
