import { FieldFeedback, FormField, fieldFeedbackAria } from "@platform/ui";
import { MORTGAGE_INPUT_CLASS } from "@/app/features/mortgages/mortgage-input-class";

export interface PayoffNumberFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  testId: string;
}

export default function PayoffNumberField({ label, value, onChange, error, hint, testId }: PayoffNumberFieldProps) {
  return (
    <FormField label={label}>
      {(field) => (
        <>
          <input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            className={MORTGAGE_INPUT_CLASS}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            data-testid={testId}
            {...fieldFeedbackAria({ id: field.id, error })}
            {...field}
          />
          <FieldFeedback id={field.id} error={error} testId={`${testId}-error`} />
          {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
        </>
      )}
    </FormField>
  );
}
