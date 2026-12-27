import { useId } from "react";
import type { LeaseTemplatePlaceholder } from "@mybookkeeper/api-client/types/lease/lease-template-placeholder";
import type { PlaceholderProvenance } from "@mybookkeeper/api-client/types/lease/placeholder-provenance";
import ProvenanceBadge from "@/app/features/leases/ProvenanceBadge";

export interface PlaceholderInputProps {
  placeholder: LeaseTemplatePlaceholder;
  value: string;
  provenance: PlaceholderProvenance;
  onChange: (next: string) => void;
  /** Why the value was refused, shown under the field. */
  error?: string;
}

/**
 * Single placeholder input field used by ``LeaseGenerateForm``. The HTML
 * input type is derived from the placeholder's ``input_type`` so the right
 * mobile keyboard / picker shows up.
 *
 * Shows a provenance badge below the input indicating where the value came
 * from (applicant, inquiry, or manually edited).
 */
export default function PlaceholderInput({
  placeholder,
  value,
  provenance,
  onChange,
  error,
}: PlaceholderInputProps) {
  const inputId = useId();
  const inputType = (() => {
    switch (placeholder.input_type) {
      case "email":
        return "email";
      case "phone":
        return "tel";
      case "date":
        return "date";
      case "number":
        return "number";
      default:
        return "text";
    }
  })();

  return (
    <div data-testid={`generate-field-${placeholder.key}`}>
      <label htmlFor={inputId} className="block text-sm font-medium mb-1">
        {placeholder.display_label}
        {placeholder.required ? <span className="text-destructive ml-0.5">*</span> : null}
      </label>
      <input
        id={inputId}
        type={inputType}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 text-sm border rounded-md"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${inputId}-error` : undefined}
        placeholder={placeholder.default_source ?? ""}
      />
      {error ? (
        <p id={`${inputId}-error`} role="alert" className="mt-1 text-xs text-destructive" data-testid={`generate-field-error-${placeholder.key}`}>
          {error}
        </p>
      ) : null}
      <div className="flex items-center gap-2 mt-0.5">
        <p className="text-xs text-muted-foreground font-mono">
          [{placeholder.key}]
        </p>
        <ProvenanceBadge provenance={provenance} />
      </div>
    </div>
  );
}
