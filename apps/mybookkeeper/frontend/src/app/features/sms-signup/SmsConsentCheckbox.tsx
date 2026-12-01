import { useId } from "react";
import { SMS_CONSENT_CHECKBOX_LABEL } from "@mybookkeeper/api-client/constants/smsConsent";
import SmsConsentDisclosure from "./SmsConsentDisclosure";

export interface SmsConsentCheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** Its own optional box, unchecked to start, never tied to accepting the Terms or Privacy Policy. */
export default function SmsConsentCheckbox({ checked, onChange }: SmsConsentCheckboxProps) {
  const uid = useId();
  const disclosureId = `${uid}-disclosure`;

  return (
    <fieldset className="rounded-md border p-3 space-y-3">
      <legend className="px-1 text-sm font-medium">Text messages (optional)</legend>
      <label className="flex min-h-[44px] items-start gap-3 cursor-pointer">
        <input
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          aria-describedby={disclosureId}
          className="mt-0.5 h-5 w-5 shrink-0 rounded border border-input accent-primary cursor-pointer"
          data-testid="sms-consent-checkbox"
        />
        <span className="text-sm font-medium leading-snug">{SMS_CONSENT_CHECKBOX_LABEL}</span>
      </label>
      <SmsConsentDisclosure id={disclosureId} />
    </fieldset>
  );
}
