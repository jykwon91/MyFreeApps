import { TilePicker } from "@platform/ui";
import { ONBOARDING_FILING_STATUS_OPTIONS, ONBOARDING_MESSAGES } from "@mybookkeeper/api-client/constants/onboarding";

export interface FilingStatusStepProps {
  value: string | null;
  onChange: (value: string) => void;
}

export default function FilingStatusStep({ value, onChange }: FilingStatusStepProps) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{ONBOARDING_MESSAGES.filingIntro}</p>
      <TilePicker
        ariaLabel={ONBOARDING_MESSAGES.filingGroup}
        options={ONBOARDING_FILING_STATUS_OPTIONS}
        value={value ?? ""}
        onChange={onChange}
      />
    </div>
  );
}
