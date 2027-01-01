import { DIALOG_SELECT_CLASS } from "@/features/discover/dialog-sections/select-class";
import { FormField, Select } from "@platform/ui";
import { EMPLOYMENT_TYPE_OPTIONS, EXPERIENCE_OPTIONS } from "@myjobhunter/api-client/constants/jsearchFilterOptions";
import type { EmploymentType } from "@myjobhunter/api-client/types/discovery/employment-type";
import type { Experience } from "@myjobhunter/api-client/types/discovery/experience";

interface JobTypeSectionProps {
  employmentType: EmploymentType;
  onEmploymentTypeChange: (next: EmploymentType) => void;
  experience: Experience;
  onExperienceChange: (next: Experience) => void;
}

/**
 * Employment-type + experience-level dropdowns. Two filters that
 * narrow JSearch's source-side results before they reach our
 * post-fetch filtering.
 */
export default function JobTypeSection({
  employmentType,
  onEmploymentTypeChange,
  experience,
  onExperienceChange,
}: JobTypeSectionProps) {
  return (
    <div className="grid grid-cols-2 gap-4">
      <FormField label="Employment type">
        {(field) => (
          <Select
            value={employmentType}
            onChange={(e) => onEmploymentTypeChange(e.target.value as EmploymentType)}
            className={DIALOG_SELECT_CLASS}
            {...field}
          >
            {EMPLOYMENT_TYPE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        )}
      </FormField>

      <FormField label="Experience">
        {(field) => (
          <Select
            value={experience}
            onChange={(e) => onExperienceChange(e.target.value as Experience)}
            className={DIALOG_SELECT_CLASS}
            {...field}
          >
            {EXPERIENCE_OPTIONS.map((option) => (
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
