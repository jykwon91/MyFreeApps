import { ChoiceGroup, LoadingButton, LoadingRegion, SectionError, Skeleton } from "@platform/mobile";
import { useMemo } from "react";
import { View } from "react-native";
import { FINANCIAL_ACCOUNT_FORM_MESSAGES as MESSAGES, FINANCIAL_ACCOUNT_MORTGAGE_SKELETON_HEIGHT } from "../../constants/financialAccountForm";
import { canLoadMore } from "../../lib/canLoadMore";
import { pickerLoadError } from "../../lib/pickerLoadError";
import PagedChoicesFooter from "../shell/PagedChoicesFooter";
import { useMortgageChoices } from "./useMortgageChoices";

interface MortgageLinkFieldProps {
  /** A mortgage's id, or "" for none. */
  value: string;
  onChange: (mortgageId: string) => void;
  disabled: boolean;
}

/** Which recorded mortgage this account belongs to, if any. Shown only for a mortgage account, so mortgages load only when the choice exists. */
export default function MortgageLinkField({ value, onChange, disabled }: MortgageLinkFieldProps) {
  const choices = useMortgageChoices();
  const { options, isLoading, hasData, error, refetch, loadMore } = choices;
  const optionsWithNone = useMemo(() => [{ value: "", label: MESSAGES.mortgageNone }, ...options], [options]);

  if (isLoading) {
    return (
      <LoadingRegion label={MESSAGES.mortgagesLoading}>
        <Skeleton height={FINANCIAL_ACCOUNT_MORTGAGE_SKELETON_HEIGHT} />
      </LoadingRegion>
    );
  }
  if (!hasData) {
    const failure = pickerLoadError({ hasLoaded: false, error, refetch }, MESSAGES.mortgagesFailed);
    return failure ? <SectionError {...failure} /> : null;
  }
  return (
    <View>
      <ChoiceGroup disabled={disabled} label={MESSAGES.mortgage} onChange={onChange} options={optionsWithNone} value={value} />
      <PagedChoicesFooter choices={choices} loadingLabel={MESSAGES.loadingMoreMortgages} />
      {canLoadMore(choices) ? (
        <LoadingButton disabled={disabled} onPress={loadMore} variant="secondary">
          {MESSAGES.showMoreMortgages}
        </LoadingButton>
      ) : null}
    </View>
  );
}
