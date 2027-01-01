import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import JobTypeSection from "../dialog-sections/JobTypeSection";
import WhereWhenSection from "../dialog-sections/WhereWhenSection";

// The dialog's inputs are 16px; a 14px select would make iOS zoom the page on focus.
describe("discover dialog selects", () => {
  it.each(["Employment type", "Experience"])("keeps the %s select at text-base", (label) => {
    render(
      <JobTypeSection employmentType="FULLTIME" onEmploymentTypeChange={vi.fn()} experience="no_experience" onExperienceChange={vi.fn()} />,
    );
    const select = screen.getByLabelText(label);
    expect(select).toHaveClass("text-base");
    expect(select).not.toHaveClass("text-sm");
  });

  it.each(["Country", "Posted"])("keeps the %s select at text-base", (label) => {
    render(<WhereWhenSection country="us" onCountryChange={vi.fn()} datePosted="all" onDatePostedChange={vi.fn()} />);
    const select = screen.getByLabelText(label);
    expect(select).toHaveClass("text-base");
    expect(select).not.toHaveClass("text-sm");
  });
});
