import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import FindOnLinkedIn from "../FindOnLinkedIn";

const { education } = vi.hoisted(() => ({
  education: { current: {} as { data?: { items: { school: string }[] }; isError: boolean; refetch: () => void } },
}));

vi.mock("@myjobhunter/api-client/store/educationApi", () => ({
  useListEducationQuery: () => education.current,
}));

const SEARCH = "https://www.linkedin.com/search/results/people/?keywords=";

describe("FindOnLinkedIn", () => {
  beforeEach(() => {
    education.current = { data: { items: [{ school: "State University" }] }, isError: false, refetch: vi.fn() };
  });

  it("shows each search's words and links them to LinkedIn's people search in a new tab", () => {
    render(<FindOnLinkedIn companyName="Acme" roleTitle="Staff Engineer" />);

    expect(screen.getByRole("textbox", { name: "Alumni of State University" })).toHaveValue('"Acme" "State University"');
    const link = screen.getByRole("link", { name: "Search LinkedIn: People in this role" });
    expect(link).toHaveAttribute("href", `${SEARCH}${encodeURIComponent('"Acme" "Staff Engineer"')}`);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("links the edited words, and has no link for none", () => {
    render(<FindOnLinkedIn companyName="Acme" />);
    const words = screen.getByRole("textbox", { name: "Recruiters" });

    fireEvent.change(words, { target: { value: "Acme talent" } });
    expect(screen.getByRole("link", { name: "Search LinkedIn: Recruiters" })).toHaveAttribute("href", `${SEARCH}Acme%20talent`);

    fireEvent.change(words, { target: { value: "" } });
    expect(screen.queryByRole("link", { name: "Search LinkedIn: Recruiters" })).toBeNull();
    expect(screen.getByRole("button", { name: "Search LinkedIn: Recruiters" })).toBeDisabled();
  });

  it("waits for the schools behind a skeleton", () => {
    education.current = { isError: false, refetch: vi.fn() };
    render(<FindOnLinkedIn companyName="Acme" />);

    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByText("Loading LinkedIn searches")).toBeInTheDocument();
  });

  it("keeps the other searches when the schools can't load, and retries", () => {
    const refetch = vi.fn();
    education.current = { isError: true, refetch };
    render(<FindOnLinkedIn companyName="Acme" />);

    expect(screen.getAllByRole("textbox")).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: "Reload schools" }));
    expect(refetch).toHaveBeenCalled();
  });
});
