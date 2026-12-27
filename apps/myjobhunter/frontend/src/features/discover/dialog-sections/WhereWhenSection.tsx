import { DIALOG_SELECT_CLASS } from "@/features/discover/dialog-sections/select-class";
import { FormField, Select } from "@platform/ui";
import { COUNTRY_OPTIONS, DATE_POSTED_OPTIONS } from "@myjobhunter/api-client/constants/jsearchFilterOptions";
import type { Country } from "@myjobhunter/api-client/types/discovery/country";
import type { DatePosted } from "@myjobhunter/api-client/types/discovery/date-posted";

interface WhereWhenSectionProps {
  country: Country;
  onCountryChange: (next: Country) => void;
  datePosted: DatePosted;
  onDatePostedChange: (next: DatePosted) => void;
}

/**
 * Country + posted-window dropdowns. Two scoping fields that determine
 * the bounds of what JSearch returns regardless of role / skill /
 * exclusion filters.
 */
export default function WhereWhenSection({
  country,
  onCountryChange,
  datePosted,
  onDatePostedChange,
}: WhereWhenSectionProps) {
  return (
    <div className="grid grid-cols-2 gap-4">
      <FormField label="Country">
        {(field) => (
          <Select
            value={country}
            onChange={(e) => onCountryChange(e.target.value as Country)}
            className={DIALOG_SELECT_CLASS}
            {...field}
          >
            {COUNTRY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        )}
      </FormField>

      <FormField label="Posted">
        {(field) => (
          <Select
            value={datePosted}
            onChange={(e) => onDatePostedChange(e.target.value as DatePosted)}
            className={DIALOG_SELECT_CLASS}
            {...field}
          >
            {DATE_POSTED_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        )}
      </FormField>
    </div>
  );
}
