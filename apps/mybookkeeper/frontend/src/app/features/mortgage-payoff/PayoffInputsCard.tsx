import { Button, FormField } from "@platform/ui";
import { formatLoanDate, formatRatePct } from "@mybookkeeper/api-client/utils/mortgageFormat";
import type { Mortgage } from "@mybookkeeper/api-client/types/mortgage/mortgage";
import Card from "@/shared/components/ui/Card";
import Select from "@/shared/components/ui/Select";
import { MORTGAGE_INPUT_CLASS } from "@/app/features/mortgages/mortgage-input-class";
import PayoffNumberField from "./PayoffNumberField";
import type { usePayoffCalculator } from "./usePayoffCalculator";

export interface PayoffInputsCardProps {
  mortgages: readonly Mortgage[];
  calculator: ReturnType<typeof usePayoffCalculator>;
}

function loanLabel(mortgage: Mortgage): string {
  return [
    mortgage.property_name ?? "Unassigned property",
    mortgage.lender,
    mortgage.interest_rate === null ? "no rate" : formatRatePct(mortgage.interest_rate),
    mortgage.rate_type === "arm" ? "ARM" : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function balanceHint(mortgage: Mortgage, isTyped: boolean): string {
  if (isTyped) return "Your figure, counted from today";
  if (mortgage.statement_date === null) return "No statement date, so counted from today";
  return `Statement date: ${formatLoanDate(mortgage.statement_date)}. Payments since then are counted as made.`;
}

export default function PayoffInputsCard({ mortgages, calculator }: PayoffInputsCardProps) {
  const { loan, fields, analysis } = calculator;
  const problems = analysis.kind === "incomplete" ? analysis.problems : {};

  return (
    <Card className="p-4 sm:p-6 space-y-4">
      <FormField label="Loan">
        {(field) => (
          <Select
            className={MORTGAGE_INPUT_CLASS}
            value={loan.id}
            onChange={(event) => calculator.selectLoan(event.target.value)}
            data-testid="payoff-loan-select"
            {...field}
          >
            {mortgages.map((mortgage) => (
              <option key={mortgage.id} value={mortgage.id}>
                {loanLabel(mortgage)}
              </option>
            ))}
          </Select>
        )}
      </FormField>
      <PayoffNumberField
        label="Extra per month ($)"
        value={calculator.extra}
        onChange={calculator.setExtra}
        error={calculator.extraError}
        testId="payoff-extra-input"
      />
      <PayoffNumberField
        label="One-time lump sum ($)"
        value={calculator.lump}
        onChange={calculator.setLump}
        error={calculator.lumpError}
        hint="Paid with your next payment"
        testId="payoff-lump-input"
      />

      <div className="border-t pt-4 space-y-4">
        <h2 className="text-base font-medium">Loan figures</h2>
        <PayoffNumberField
          label="Balance ($)"
          value={fields.balance}
          onChange={(value) => calculator.setField("balance", value)}
          error={problems.balance}
          hint={balanceHint(loan, calculator.isBalanceTyped)}
          testId="payoff-balance-input"
        />
        <PayoffNumberField
          label="Interest rate (%)"
          value={fields.rate}
          onChange={(value) => calculator.setField("rate", value)}
          error={problems.rate}
          testId="payoff-rate-input"
        />
        <PayoffNumberField
          label="Monthly principal + interest ($)"
          value={fields.payment}
          onChange={(value) => calculator.setField("payment", value)}
          error={problems.payment}
          hint="Without escrow"
          testId="payoff-payment-input"
        />
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">Changes here aren&apos;t saved.</p>
          <Button
            type="button"
            variant="secondary"
            disabled={!calculator.hasTypedFields}
            onClick={calculator.resetFields}
            data-testid="payoff-reset-button"
          >
            Reset
          </Button>
        </div>
      </div>
    </Card>
  );
}
