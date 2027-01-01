import { FormField, Select } from "@platform/ui";
import type { SelectorFieldControlProps } from "@/types/lineup/selectorFieldControlProps";

/** One select of the cascade, in either the dense `compact` or full-width `form` look. */
export default function SelectorFieldControl({
  variant,
  label,
  value,
  placeholder,
  options,
  disabled,
  onChange,
  optionClassName,
  error,
}: SelectorFieldControlProps) {
  const optionEls = options.map((o) => (
    <option key={o.id} value={o.id} className={optionClassName}>
      {o.label}
    </option>
  ));

  if (variant === "compact") {
    return (
      <label className="flex flex-col gap-0.5">
        <span className="text-xs text-muted-foreground">{label}</span>
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          className="h-8 rounded border border-input bg-background px-2 text-xs disabled:opacity-50"
        >
          <option value="">{placeholder}</option>
          {optionEls}
        </select>
      </label>
    );
  }

  return (
    <FormField label={label}>
      {(field) => (
        <>
          <Select
            value={value}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
            {...field}
          >
            <option value="">{placeholder}</option>
            {optionEls}
          </Select>
          {error && <p className="text-xs text-destructive mt-1">{error}</p>}
        </>
      )}
    </FormField>
  );
}
