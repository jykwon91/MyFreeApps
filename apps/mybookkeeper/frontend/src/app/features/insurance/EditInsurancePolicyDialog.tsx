import { NUMBER_INPUT_DECIMAL_SEPARATOR } from "@platform/ui/constants/number-input-decimal-separator";
import { useState } from "react";
import { Button, LoadingButton, showError, showSuccess } from "@platform/ui";
import { policyToFormValues, toPolicyPayload } from "@mybookkeeper/api-client/utils/insurancePolicyForm";
import { useUpdateInsurancePolicyMutation } from "@mybookkeeper/api-client/store/insurancePoliciesApi";
import type { InsurancePolicyDetail } from "@mybookkeeper/api-client/types/insurance/insurance-policy-detail";
import type { InsurancePolicyFormValues } from "@mybookkeeper/api-client/types/insurance/insurance-policy-form-values";
import FormDialogShell from "@/shared/components/ui/FormDialogShell";
import InsurancePolicyFormFields from "./InsurancePolicyFormFields";
import { useInsurancePolicyFormCheck } from "./useInsurancePolicyFormCheck";

export interface EditInsurancePolicyDialogProps {
  policy: InsurancePolicyDetail;
  onClose: () => void;
}

/**
 * Modal dialog for correcting a stored policy.
 *
 * Premiums move at every renewal, so a policy recorded once and never editable
 * would go stale the first time the carrier repriced it — and the operator's
 * only recourse would be to delete the row, taking its attachments with it.
 */
export default function EditInsurancePolicyDialog({
  policy,
  onClose,
}: EditInsurancePolicyDialogProps) {
  const [updatePolicy, { isLoading }] = useUpdateInsurancePolicyMutation();
  const [values, setValues] = useState<InsurancePolicyFormValues>(() =>
    policyToFormValues(policy, NUMBER_INPUT_DECIMAL_SEPARATOR),
  );
  const { problems, passes } = useInsurancePolicyFormCheck(values);

  function handleChange<K extends keyof InsurancePolicyFormValues>(
    field: K,
    value: InsurancePolicyFormValues[K],
  ) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!passes()) return;

    try {
      await updatePolicy({
        policyId: policy.id,
        data: toPolicyPayload(values, NUMBER_INPUT_DECIMAL_SEPARATOR),
      }).unwrap();
      showSuccess("Insurance policy updated.");
      onClose();
    } catch {
      showError("Couldn't save the policy. Please try again.");
    }
  }

  return (
    <FormDialogShell
      title="Edit insurance policy"
      testId="edit-insurance-policy-dialog"
      onClose={onClose}
      width="wide"
    >
      <form noValidate onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4">
        <InsurancePolicyFormFields
          values={values}
          onChange={handleChange}
          problems={problems}
        />

        <div className="flex gap-3 pt-2 justify-end">
          <Button type="button" variant="secondary" size="md" onClick={onClose}>
            Cancel
          </Button>
          <LoadingButton
            type="submit"
            variant="primary"
            size="md"
            isLoading={isLoading}
            loadingText="Saving..."
            data-testid="insurance-policy-update-button"
          >
            Save changes
          </LoadingButton>
        </div>
      </form>
    </FormDialogShell>
  );
}
