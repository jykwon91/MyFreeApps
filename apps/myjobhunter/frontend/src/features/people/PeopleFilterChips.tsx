import { FOLLOW_UP_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/followUpMessages";
import type { PeopleFilterChipsProps } from "@/types/people/people-filter-chips-props";

export default function PeopleFilterChips({ options, value, onChange }: PeopleFilterChipsProps) {
  return (
    <div role="group" aria-label={MESSAGES.filtersLabel} className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`min-h-[44px] rounded-full border px-4 text-sm font-medium ${
            option.value === value
              ? "border-primary bg-primary text-primary-foreground"
              : "border-input bg-background text-muted-foreground hover:text-foreground"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
