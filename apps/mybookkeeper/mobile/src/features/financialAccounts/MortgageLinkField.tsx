import { FINANCIAL_ACCOUNT_FORM_MESSAGES as MESSAGES } from "../../constants/financialAccountForm";
import type { MortgageLinkFieldProps } from "../../types/MortgageLinkFieldProps";
import PagedChoiceField from "../shell/PagedChoiceField";
import { useMortgageChoices } from "./useMortgageChoices";

/** Which recorded mortgage this account belongs to, if any. Shown only for a mortgage account, so mortgages load only when the choice exists. */
export default function MortgageLinkField({ value, onChange, disabled }: MortgageLinkFieldProps) {
  const choices = useMortgageChoices();
  return (
    <PagedChoiceField
      choices={choices}
      disabled={disabled}
      failedMessage={MESSAGES.mortgagesFailed}
      label={MESSAGES.mortgage}
      loadingLabel={MESSAGES.mortgagesLoading}
      loadingMoreLabel={MESSAGES.loadingMoreMortgages}
      noneLabel={MESSAGES.mortgageNone}
      onChange={onChange}
      showMoreLabel={MESSAGES.showMoreMortgages}
      value={value}
    />
  );
}
