import { TRANSACTION_SCOPE_CHOICES } from "@mybookkeeper/api-client/constants/transactionScopes";
import { TAX_RELEVANT_OPTIONS } from "@mybookkeeper/api-client/constants/taxRelevantOptions";
import { TRANSACTION_STATUS_OPTIONS } from "@mybookkeeper/api-client/constants/transactionStatusOptions";
import { TRANSACTION_SORT_FIELDS } from "@mybookkeeper/api-client/constants/transactionSort";
import { TRANSACTION_ACCOUNT_MESSAGES } from "@mybookkeeper/api-client/constants/transactionAccountMessages";
import type { FinancialAccount } from "@mybookkeeper/api-client/types/financial-account/financial-account";
import { financialAccountLabel } from "@mybookkeeper/api-client/utils/financialAccountLabel";
import type { Property } from "@mybookkeeper/api-client/types/property/property";
import { LoadingButton, MIN_TOUCH_TARGET, OptionRow, PinnedBar, ScrollWithPinnedBar, SectionError, type SectionErrorProps, SheetModal, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { SCOPE_FILTER, STATUS_FILTER, TAX_FILTER, TRANSACTION_PERIOD, TRANSACTION_PERIOD_OPTIONS, TRANSACTION_TYPES, TRANSACTION_VIEW, UNASSIGNED_PROPERTY } from "../../constants/transactionFilters";
import { isoFromDate, monthName } from "../../lib/localDate";
import type { TransactionFilters } from "../../types/TransactionFilters";
import FilterSheetSection from "../shell/FilterSheetSection";
import SortSections from "../shell/SortSections";
import CustomRangeFields from "./CustomRangeFields";
import { categoryLabel } from "./transactionDisplay";
import { clearedFilters } from "./transactionFilters";
import { useFilterCategories } from "./useFilterCategories";

/** Picking "Custom range" starts from the first of this month to today, or from the range already chosen. */
function customRangeStart(draft: TransactionFilters): Partial<TransactionFilters> {
  const today = new Date();
  return {
    period: TRANSACTION_PERIOD.CUSTOM,
    month: null,
    startDate: draft.startDate ?? isoFromDate(new Date(today.getFullYear(), today.getMonth(), 1)),
    endDate: draft.endDate ?? isoFromDate(today),
  };
}

/** Mounted only while open, so its choices start from what's applied and Close discards them. */
export default function TransactionFilterSheet({
  filters,
  properties,
  propertiesLoadError,
  accounts,
  accountsLoadError,
  today,
  onApply,
  onClose,
}: {
  filters: TransactionFilters;
  properties: readonly Property[];
  /** Set when the properties couldn't load, so the list below isn't mistaken for all of them. */
  propertiesLoadError?: SectionErrorProps;
  /** Every account, closed ones too: old rows are still filed under them. */
  accounts: readonly FinancialAccount[];
  /** Set when the accounts couldn't load, so a missing list isn't mistaken for having none. */
  accountsLoadError?: SectionErrorProps;
  /** The day the period choices count from. */
  today: Date;
  onApply: (filters: TransactionFilters) => void;
  onClose: () => void;
}) {
  const { colors, spacing, fontSize } = useTheme();
  const [draft, setDraft] = useState(filters);
  const update = (change: Partial<TransactionFilters>) => setDraft((current) => ({ ...current, ...change }));
  const categories = useFilterCategories(draft, today);

  const bar = (
    <PinnedBar
      bottomSpacing={spacing.lg}
      style={{ flexDirection: "row", gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.lg, borderTopWidth: 1, borderTopColor: colors.border }}
    >
      <LoadingButton
        onPress={() => setDraft({ ...clearedFilters(draft), vendor: draft.vendor })}
        style={{ flex: 1 }}
        variant="secondary"
      >
        Clear all
      </LoadingButton>
      <LoadingButton onPress={() => onApply(draft)} style={{ flex: 2 }}>
        Show results
      </LoadingButton>
    </PinnedBar>
  );

  return (
    <SheetModal isOpen onRequestClose={onClose}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingLeft: spacing.lg, paddingTop: spacing.sm }}>
        <Text accessibilityRole="header" style={{ flex: 1, fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
          Filters
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={onClose}
          style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center", paddingHorizontal: spacing.lg }}
        >
          <Text style={{ fontSize: fontSize.md, color: colors.primary }}>Close</Text>
        </Pressable>
      </View>
      <ScrollWithPinnedBar bar={bar}>
        {draft.view === TRANSACTION_VIEW.REVIEW ? null : (
          <FilterSheetSection title="Period">
            {/* A month comes from a link, such as a bar on Home, so it's offered only when it was applied. */}
            {filters.month ? (
              <OptionRow
                isSelected={draft.month === filters.month}
                label={monthName(filters.month, "long")}
                onPress={() => update({ month: filters.month })}
              />
            ) : null}
            {TRANSACTION_PERIOD_OPTIONS.map((option) => (
              <OptionRow
                isSelected={draft.month === null && draft.period === option.value}
                key={option.value}
                label={option.label}
                onPress={() => update({ period: option.value, month: null, startDate: null, endDate: null })}
              />
            ))}
            <OptionRow
              isSelected={draft.month === null && draft.period === TRANSACTION_PERIOD.CUSTOM}
              label="Custom range"
              onPress={() => update(customRangeStart(draft))}
            />
            {draft.month === null && draft.period === TRANSACTION_PERIOD.CUSTOM && draft.startDate && draft.endDate ? (
              <CustomRangeFields
                endDate={draft.endDate}
                onChange={({ startDate, endDate }) => update({ startDate, endDate })}
                startDate={draft.startDate}
              />
            ) : null}
          </FilterSheetSection>
        )}
        {/* The review queue is the rows waiting for review, whatever their status. */}
        {draft.view === TRANSACTION_VIEW.REVIEW ? null : (
          <FilterSheetSection title={STATUS_FILTER.title}>
            <OptionRow isSelected={draft.status === null} label={STATUS_FILTER.any} onPress={() => update({ status: null })} />
            {TRANSACTION_STATUS_OPTIONS.map((option) => (
              <OptionRow
                isSelected={draft.status === option.value}
                key={option.value}
                label={option.label}
                onPress={() => update({ status: option.value })}
              />
            ))}
          </FilterSheetSection>
        )}
        <FilterSheetSection title="Type">
          <OptionRow isSelected={draft.type === null} label="Income and expenses" onPress={() => update({ type: null })} />
          {TRANSACTION_TYPES.map((option) => (
            <OptionRow
              isSelected={draft.type === option.value}
              key={option.value}
              label={option.label}
              onPress={() => update({ type: option.value, category: null })}
            />
          ))}
        </FilterSheetSection>
        <FilterSheetSection title="Property">
          <OptionRow isSelected={draft.propertyId === null} label="All properties" onPress={() => update({ propertyId: null })} />
          {propertiesLoadError ? <SectionError {...propertiesLoadError} /> : null}
          {properties.map((property) => (
            <OptionRow
              isSelected={draft.propertyId === property.id}
              key={property.id}
              label={property.name}
              onPress={() => update({ propertyId: property.id })}
            />
          ))}
          <OptionRow
            isSelected={draft.propertyId === UNASSIGNED_PROPERTY}
            label="No property"
            onPress={() => update({ propertyId: UNASSIGNED_PROPERTY })}
          />
        </FilterSheetSection>
        {accounts.length > 0 || accountsLoadError || draft.accountId !== null ? (
          <FilterSheetSection title={TRANSACTION_ACCOUNT_MESSAGES.label}>
            <OptionRow isSelected={draft.accountId === null} label={TRANSACTION_ACCOUNT_MESSAGES.allAccounts} onPress={() => update({ accountId: null })} />
            {accountsLoadError ? <SectionError {...accountsLoadError} /> : null}
            {accounts.map((account) => (
              <OptionRow
                isSelected={draft.accountId === account.id}
                key={account.id}
                label={financialAccountLabel(account)}
                onPress={() => update({ accountId: account.id })}
              />
            ))}
          </FilterSheetSection>
        ) : null}
        <FilterSheetSection title="Category">
          <OptionRow isSelected={draft.category === null} label="All categories" onPress={() => update({ category: null })} />
          {categories.map((category) => (
            <OptionRow
              isSelected={draft.category === category}
              key={category}
              label={categoryLabel(category)}
              onPress={() => update({ category })}
            />
          ))}
        </FilterSheetSection>
        <FilterSheetSection title={SCOPE_FILTER.title}>
          <OptionRow isSelected={draft.scope === null} label={SCOPE_FILTER.any} onPress={() => update({ scope: null })} />
          {TRANSACTION_SCOPE_CHOICES.map((option) => (
            <OptionRow
              isSelected={draft.scope === option.value}
              key={option.value}
              label={option.label}
              onPress={() => update({ scope: option.value })}
            />
          ))}
        </FilterSheetSection>
        <FilterSheetSection title={TAX_FILTER.title}>
          <OptionRow isSelected={draft.taxRelevant === null} label={TAX_FILTER.either} onPress={() => update({ taxRelevant: null })} />
          {TAX_RELEVANT_OPTIONS.map((option) => (
            <OptionRow
              isSelected={draft.taxRelevant === option.value}
              key={option.value}
              label={option.label}
              onPress={() => update({ taxRelevant: option.value })}
            />
          ))}
        </FilterSheetSection>
        {/* The review queue keeps its order, so approving walks on to the next one in it. */}
        {draft.view === TRANSACTION_VIEW.REVIEW ? null : (
          <SortSections
            direction={draft.sortDir}
            field={draft.sortBy}
            fields={TRANSACTION_SORT_FIELDS}
            onDirectionChange={(sortDir) => update({ sortDir })}
            onFieldChange={(sortBy) => update({ sortBy })}
          />
        )}
      </ScrollWithPinnedBar>
    </SheetModal>
  );
}
