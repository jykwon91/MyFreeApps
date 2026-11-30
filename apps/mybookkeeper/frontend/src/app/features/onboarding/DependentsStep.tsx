import { MAX_DEPENDENTS, MIN_DEPENDENTS, ONBOARDING_MESSAGES } from "@mybookkeeper/api-client/constants/onboarding";
import { dependentsLabel } from "@mybookkeeper/api-client/utils/dependentsLabel";

export interface DependentsStepProps {
  value: number;
  onChange: (value: number) => void;
}

export default function DependentsStep({ value, onChange }: DependentsStepProps) {
  function decrement() {
    if (value > MIN_DEPENDENTS) onChange(value - 1);
  }

  function increment() {
    if (value < MAX_DEPENDENTS) onChange(value + 1);
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">{ONBOARDING_MESSAGES.dependentsIntro}</p>
      <div className="flex flex-col items-center gap-4">
        <p className="text-sm font-medium">{ONBOARDING_MESSAGES.dependentsQuestion}</p>
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={decrement}
            disabled={value <= MIN_DEPENDENTS}
            aria-label={ONBOARDING_MESSAGES.decrease}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-input text-xl font-medium hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            −
          </button>
          <span className="w-12 text-center text-4xl font-semibold tabular-nums">{value}</span>
          <button
            type="button"
            onClick={increment}
            disabled={value >= MAX_DEPENDENTS}
            aria-label={ONBOARDING_MESSAGES.increase}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-input text-xl font-medium hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            +
          </button>
        </div>
        <p className="text-xs text-muted-foreground">{dependentsLabel(value)}</p>
      </div>
      <p className="text-xs text-muted-foreground text-center">{ONBOARDING_MESSAGES.dependentsFootnote}</p>
    </div>
  );
}
