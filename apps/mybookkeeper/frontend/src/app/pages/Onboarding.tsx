import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { cn } from "@/shared/utils/cn";
import { showError, showSuccess, Button, LoadingButton } from "@platform/ui";
import { useCompleteOnboardingMutation } from "@mybookkeeper/api-client/store/taxProfileApi";
import TaxSituationStep from "@/app/features/onboarding/TaxSituationStep";
import FilingStatusStep from "@/app/features/onboarding/FilingStatusStep";
import DependentsStep from "@/app/features/onboarding/DependentsStep";
import OnboardingWayOut from "@/app/features/onboarding/OnboardingWayOut";
import OnboardingWorkspaceName from "@/app/features/onboarding/OnboardingWorkspaceName";
import { isNoResponse } from "@platform/core/utils/isNoResponse";
import {
  INITIAL_ONBOARDING_DATA,
  ONBOARDING_MESSAGES,
  ONBOARDING_STEP_LABELS as STEP_LABELS,
  ONBOARDING_TOTAL_STEPS as TOTAL_STEPS,
} from "@mybookkeeper/api-client/constants/onboarding";
import { onboardingCanProceed } from "@mybookkeeper/api-client/utils/onboardingCanProceed";
import { onboardingRequest } from "@mybookkeeper/api-client/utils/onboardingRequest";

export default function Onboarding() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [data, setData] = useState(INITIAL_ONBOARDING_DATA);
  const [completeOnboarding, { isLoading }] = useCompleteOnboardingMutation();

  const canProceed = onboardingCanProceed(step, data);

  async function handleNext() {
    if (step < TOTAL_STEPS - 1) {
      setStep((prev) => prev + 1);
      return;
    }

    const request = onboardingRequest(data);
    if (!request) return;

    try {
      await completeOnboarding(request).unwrap();
      showSuccess(ONBOARDING_MESSAGES.success);
      navigate("/");
    } catch (error) {
      showError(isNoResponse(error) ? ONBOARDING_MESSAGES.offline : ONBOARDING_MESSAGES.failure);
    }
  }

  function handleBack() {
    setStep((prev) => prev - 1);
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-muted px-4 py-8">
      <div className="bg-card border rounded-lg shadow-sm w-full max-w-lg">
        <div className="p-6 pb-0">
          <h1 className="text-2xl font-semibold mb-1">{ONBOARDING_MESSAGES.title}</h1>
          <OnboardingWorkspaceName />
          <p className="text-sm text-muted-foreground mb-6">{ONBOARDING_MESSAGES.intro}</p>

          <div className="flex items-center gap-2 mb-6">
            {STEP_LABELS.map((label, i) => (
              <div key={label} className="flex items-center gap-2 flex-1 last:flex-none">
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={cn(
                      "flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium",
                      i < step
                        ? "bg-primary text-primary-foreground"
                        : i === step
                        ? "border-2 border-primary text-primary"
                        : "bg-muted text-muted-foreground",
                    )}
                  >
                    {i < step ? (
                      <svg className="h-3 w-3" viewBox="0 0 12 12" fill="none">
                        <path d="M2 6l3 3 5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    ) : (
                      i + 1
                    )}
                  </span>
                  <span
                    className={cn(
                      "text-xs hidden sm:block",
                      i === step ? "text-foreground font-medium" : "text-muted-foreground",
                    )}
                  >
                    {label}
                  </span>
                </div>
                {i < STEP_LABELS.length - 1 && (
                  <div
                    className={cn(
                      "flex-1 h-px",
                      i < step ? "bg-primary" : "bg-border",
                    )}
                  />
                )}
              </div>
            ))}
          </div>

          {/* Focus stays on Next or Back, so the new step is announced from here. */}
          <p className="text-xs text-muted-foreground mb-4" aria-live="polite">
            {ONBOARDING_MESSAGES.stepCounter(step + 1, TOTAL_STEPS)}
          </p>
        </div>

        <div className="px-6 pb-6 space-y-6">
          {step === 0 && (
            <TaxSituationStep
              value={data.tax_situations}
              onChange={(tax_situations) => setData((prev) => ({ ...prev, tax_situations }))}
            />
          )}
          {step === 1 && (
            <FilingStatusStep
              value={data.filing_status}
              onChange={(filing_status) => setData((prev) => ({ ...prev, filing_status }))}
            />
          )}
          {step === 2 && (
            <DependentsStep
              value={data.dependents_count}
              onChange={(dependents_count) => setData((prev) => ({ ...prev, dependents_count }))}
            />
          )}

          <div className="flex items-center justify-between pt-2">
            {step > 0 ? (
              <Button variant="secondary" onClick={handleBack} disabled={isLoading}>
                {ONBOARDING_MESSAGES.back}
              </Button>
            ) : (
              <div />
            )}
            <LoadingButton
              onClick={handleNext}
              disabled={!canProceed}
              isLoading={isLoading}
              loadingText={step === TOTAL_STEPS - 1 ? ONBOARDING_MESSAGES.finishing : undefined}
            >
              {step === TOTAL_STEPS - 1 ? ONBOARDING_MESSAGES.finish : ONBOARDING_MESSAGES.next}
            </LoadingButton>
          </div>
        </div>
        <OnboardingWayOut disabled={isLoading} />
      </div>
    </div>
  );
}
