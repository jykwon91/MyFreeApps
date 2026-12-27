/**
 * Tests for DiscoveredJobCard — verdict badge, promoted state, source badge,
 * and "View application" link introduced in PR 7.
 */
import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { showError } from "@platform/ui";
import { MemoryRouter } from "react-router-dom";
import DiscoveredJobCard from "../DiscoveredJobCard";
import type { DiscoveredJob } from "@myjobhunter/api-client/types/discovery/discovered-job";
import type { DiscoverySource } from "@myjobhunter/api-client/types/discovery/discovery-source";

const { linkCompany, onShowPeople } = vi.hoisted(() => ({ linkCompany: vi.fn(), onShowPeople: vi.fn() }));

vi.mock("lucide-react", () => ({
  Bookmark: () => null,
  Briefcase: () => null,
  Check: () => null,
  ExternalLink: () => null,
  Loader2: () => null,
  Users: () => null,
  X: () => null,
}));

vi.mock("@platform/ui", () => ({
  Badge: ({ label }: { label: string }) => <span data-testid="badge">{label}</span>,
  Button: ({ children, onClick, disabled, "aria-label": ariaLabel }: { children: React.ReactNode; onClick?: () => void; disabled?: boolean; "aria-label"?: string }) => (
    <button onClick={onClick} disabled={disabled} aria-label={ariaLabel}>{children}</button>
  ),
  LoadingButton: ({ children, onClick, disabled, isLoading }: { children: React.ReactNode; onClick?: () => void; disabled?: boolean; isLoading?: boolean }) => (
    <button onClick={onClick} disabled={disabled || isLoading}>{children}</button>
  ),
  Card: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div className={className}>{children}</div>
  ),
  showError: vi.fn(),
  showSuccess: vi.fn(),
}));

vi.mock("@myjobhunter/api-client/store/discoverApi", () => ({
  useDismissDiscoveredJobMutation: () => [vi.fn(), { isLoading: false }],
  useLinkDiscoveredJobCompanyMutation: () => [linkCompany, { isLoading: false }],
  useSaveDiscoveredJobMutation: () => [vi.fn(), { isLoading: false }],
  usePromoteDiscoveredJobMutation: () => [vi.fn(), { isLoading: false }],
}));

// Dismiss and Undo are covered for real, store and all, in DiscoverDismissUndo.test.tsx.
vi.mock("react-redux", () => ({ useDispatch: () => vi.fn() }));

function renderInRouter(ui: React.ReactElement) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return render(<MemoryRouter>{ui as any}</MemoryRouter>);
}

function makeJob(overrides: Partial<DiscoveredJob> = {}): DiscoveredJob {
  return {
    id: "job-1",
    source: "jsearch",
    source_publisher: null,
    source_url: null,
    title: "Senior Backend Engineer",
    company_name: "Acme Corp",
    location: "Remote",
    remote_type: "remote",
    description: null,
    posted_at: null,
    discovered_at: "2026-05-08T10:00:00Z",
    salary_min: null,
    salary_max: null,
    salary_currency: "USD",
    salary_period: null,
    score: null,
    score_reason: null,
    scored_at: null,
    dismissed_at: null,
    dismissed_reason: null,
    saved_at: null,
    promoted_application_id: null,
    verdict: null,
    discovery_source_id: null,
    known_connections_count: 0,
    ...overrides,
  };
}

describe("DiscoveredJobCard — verdict badge", () => {
  it("shows no verdict badge when verdict is null (unscored)", () => {
    renderInRouter(<DiscoveredJobCard onShowPeople={onShowPeople} job={makeJob({ verdict: null })} />);
    expect(screen.queryByTestId("badge")).toBeNull();
  });

  it("shows 'Strong fit' badge for strong_fit verdict", () => {
    renderInRouter(<DiscoveredJobCard onShowPeople={onShowPeople} job={makeJob({ verdict: "strong_fit", score: 90 })} />);
    expect(screen.getByTestId("badge")).toHaveTextContent("Strong fit");
  });

  it("shows 'Worth considering' badge for worth_considering verdict", () => {
    renderInRouter(<DiscoveredJobCard onShowPeople={onShowPeople} job={makeJob({ verdict: "worth_considering", score: 70 })} />);
    expect(screen.getByTestId("badge")).toHaveTextContent("Worth considering");
  });

  it("shows 'Stretch' badge for stretch verdict", () => {
    renderInRouter(<DiscoveredJobCard onShowPeople={onShowPeople} job={makeJob({ verdict: "stretch", score: 40 })} />);
    expect(screen.getByTestId("badge")).toHaveTextContent("Stretch");
  });

  it("shows 'Mismatch' badge for mismatch verdict", () => {
    renderInRouter(<DiscoveredJobCard onShowPeople={onShowPeople} job={makeJob({ verdict: "mismatch", score: 15 })} />);
    expect(screen.getByTestId("badge")).toHaveTextContent("Mismatch");
  });

  it("renders the job title and company name", () => {
    renderInRouter(<DiscoveredJobCard onShowPeople={onShowPeople} job={makeJob()} />);
    expect(screen.getByText("Senior Backend Engineer")).toBeInTheDocument();
    expect(screen.getByText(/Acme Corp/)).toBeInTheDocument();
  });
});

describe("DiscoveredJobCard — unscored visual signal (PR 4b)", () => {
  it("shows the static 'Not scored' pill when unscored and the scoring window is closed", () => {
    renderInRouter(
      <DiscoveredJobCard onShowPeople={onShowPeople}
        job={makeJob({ verdict: null, score: null })}
        isScoringInFlight={false}
      />,
    );
    const pill = screen.getByTestId("discovered-job-awaiting-score");
    expect(pill).toBeInTheDocument();
    expect(pill).toHaveTextContent("Not scored");
    // Regression: a score===null card in the steady state must NOT animate.
    // The perpetual "Scoring" spinner was the bug — the static pill is a
    // real terminal state, not a spinner that never resolves.
    expect(
      screen.queryByTestId("discovered-job-scoring-spinner"),
    ).toBeNull();
  });

  it("shows a spinner when unscored and the scoring window is open", () => {
    renderInRouter(
      <DiscoveredJobCard onShowPeople={onShowPeople}
        job={makeJob({ verdict: null, score: null })}
        isScoringInFlight={true}
      />,
    );
    expect(
      screen.getByTestId("discovered-job-scoring-spinner"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("discovered-job-awaiting-score"),
    ).toBeNull();
  });

  it("shows neither pill nor spinner when the job already has a verdict", () => {
    renderInRouter(
      <DiscoveredJobCard onShowPeople={onShowPeople}
        job={makeJob({ verdict: "strong_fit", score: 90 })}
        isScoringInFlight={true}
      />,
    );
    expect(
      screen.queryByTestId("discovered-job-awaiting-score"),
    ).toBeNull();
    expect(
      screen.queryByTestId("discovered-job-scoring-spinner"),
    ).toBeNull();
  });

  it.each([
    [false, "discovered-job-awaiting-score"],
    [true, "discovered-job-scoring-spinner"],
  ])("outlines the unscored pill (scoring %s) in the border colour, not the near-white muted fill", (inFlight, testId) => {
    renderInRouter(
      <DiscoveredJobCard onShowPeople={onShowPeople} job={makeJob({ verdict: null, score: null })} isScoringInFlight={inFlight} />,
    );
    const pill = screen.getByTestId(testId);
    expect(pill).toHaveClass("border-border");
    expect(pill).not.toHaveClass("border-muted");
  });

  it("defaults isScoringInFlight to false when omitted (static pill, no spinner)", () => {
    renderInRouter(<DiscoveredJobCard onShowPeople={onShowPeople} job={makeJob({ verdict: null, score: null })} />);
    // Default falsy → static pill, not the spinner.
    expect(
      screen.getByTestId("discovered-job-awaiting-score"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("discovered-job-scoring-spinner"),
    ).toBeNull();
  });
});

describe("DiscoveredJobCard — score-staleness pill (score-staleness-signal PR)", () => {
  // A scored job with a profile-updated-at that is NEWER than scored_at
  // → the score is stale, the "Re-scoring soon" pill should appear.
  it("shows 'Re-scoring soon' pill when scored_at is older than profileUpdatedAt", () => {
    renderInRouter(
      <DiscoveredJobCard onShowPeople={onShowPeople}
        job={makeJob({
          verdict: "strong_fit",
          score: 90,
          scored_at: "2026-05-08T10:00:00Z",
        })}
        profileUpdatedAt="2026-05-09T12:00:00Z"
      />,
    );
    expect(
      screen.getByTestId("discovered-job-score-stale"),
    ).toBeInTheDocument();
  });

  it("does NOT show the staleness pill when scored_at is newer than profileUpdatedAt", () => {
    renderInRouter(
      <DiscoveredJobCard onShowPeople={onShowPeople}
        job={makeJob({
          verdict: "strong_fit",
          score: 90,
          scored_at: "2026-05-10T10:00:00Z",
        })}
        profileUpdatedAt="2026-05-09T12:00:00Z"
      />,
    );
    expect(
      screen.queryByTestId("discovered-job-score-stale"),
    ).toBeNull();
  });

  it("does NOT show the staleness pill when profileUpdatedAt is null", () => {
    renderInRouter(
      <DiscoveredJobCard onShowPeople={onShowPeople}
        job={makeJob({
          verdict: "strong_fit",
          score: 90,
          scored_at: "2026-05-08T10:00:00Z",
        })}
        profileUpdatedAt={null}
      />,
    );
    expect(
      screen.queryByTestId("discovered-job-score-stale"),
    ).toBeNull();
  });

  it("does NOT show the staleness pill when profileUpdatedAt is omitted (default)", () => {
    renderInRouter(
      <DiscoveredJobCard onShowPeople={onShowPeople}
        job={makeJob({
          verdict: "strong_fit",
          score: 90,
          scored_at: "2026-05-08T10:00:00Z",
        })}
      />,
    );
    expect(
      screen.queryByTestId("discovered-job-score-stale"),
    ).toBeNull();
  });

  it("does NOT show the staleness pill for a truly unscored card (score=null) even if profile is newer", () => {
    // An unscored card already shows "Awaiting AI score". The staleness pill
    // is only meaningful when there IS an existing score to call stale.
    renderInRouter(
      <DiscoveredJobCard onShowPeople={onShowPeople}
        job={makeJob({ verdict: null, score: null, scored_at: null })}
        profileUpdatedAt="2026-05-09T12:00:00Z"
      />,
    );
    expect(
      screen.queryByTestId("discovered-job-score-stale"),
    ).toBeNull();
    // The regular "Awaiting AI score" pill should still be there.
    expect(
      screen.getByTestId("discovered-job-awaiting-score"),
    ).toBeInTheDocument();
  });

  it("shows both the verdict badge AND the staleness pill for a stale scored card", () => {
    renderInRouter(
      <DiscoveredJobCard onShowPeople={onShowPeople}
        job={makeJob({
          verdict: "worth_considering",
          score: 70,
          scored_at: "2026-05-08T10:00:00Z",
        })}
        profileUpdatedAt="2026-05-09T12:00:00Z"
      />,
    );
    // Verdict badge rendered (via the mocked Badge)
    expect(screen.getByTestId("badge")).toHaveTextContent("Worth considering");
    // Staleness pill also rendered
    expect(screen.getByTestId("discovered-job-score-stale")).toBeInTheDocument();
  });
});

describe("DiscoveredJobCard — post-promote view application link (PR 7)", () => {
  it("shows 'Applied' badge when job is promoted", () => {
    renderInRouter(
      <DiscoveredJobCard onShowPeople={onShowPeople}
        job={makeJob({ promoted_application_id: "app-abc-123" })}
      />,
    );
    expect(screen.getByTestId("promoted-applied-badge")).toBeInTheDocument();
    expect(screen.getByTestId("promoted-applied-badge")).toHaveTextContent("Applied");
  });

  it("shows 'View application' link pointing to the application detail page", () => {
    renderInRouter(
      <DiscoveredJobCard onShowPeople={onShowPeople}
        job={makeJob({ promoted_application_id: "app-abc-123" })}
      />,
    );
    const link = screen.getByTestId("view-application-link");
    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute("href", "/applications/app-abc-123");
  });

  it("offers no Save or Dismiss on an applied posting", () => {
    renderInRouter(
      <DiscoveredJobCard onShowPeople={onShowPeople} job={makeJob({ promoted_application_id: "app-abc-123" })} />,
    );
    expect(screen.queryByRole("button", { name: "Dismiss this posting" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Saved?$/ })).toBeNull();
  });

  it("offers Save and Dismiss on a posting not yet applied", () => {
    renderInRouter(<DiscoveredJobCard onShowPeople={onShowPeople} job={makeJob()} />);
    expect(screen.getByRole("button", { name: "Dismiss this posting" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });

  it("does not show 'View application' link when not promoted", () => {
    renderInRouter(
      <DiscoveredJobCard onShowPeople={onShowPeople} job={makeJob({ promoted_application_id: null })} />,
    );
    expect(screen.queryByTestId("view-application-link")).toBeNull();
    expect(screen.queryByTestId("promoted-applied-badge")).toBeNull();
  });
});

describe("DiscoveredJobCard — Open link", () => {
  it("links to a web posting", () => {
    renderInRouter(<DiscoveredJobCard onShowPeople={onShowPeople} job={makeJob({ source_url: "https://jobs.example.com/123" })} />);
    expect(screen.getByRole("link", { name: /open/i })).toHaveAttribute("href", "https://jobs.example.com/123");
  });

  it("has no Open link for a posting URL that isn't a web link, such as javascript:", () => {
    renderInRouter(<DiscoveredJobCard onShowPeople={onShowPeople} job={makeJob({ source_url: "javascript:alert(1)" })} />);
    expect(screen.queryByRole("link", { name: /open/i })).toBeNull();
  });

  it("has no Open link without a posting URL", () => {
    renderInRouter(<DiscoveredJobCard onShowPeople={onShowPeople} job={makeJob({ source_url: null })} />);
    expect(screen.queryByRole("link", { name: /open/i })).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Source-name badge (filter chips feature)
// ---------------------------------------------------------------------------

function makeSource(overrides: Partial<DiscoverySource> = {}): DiscoverySource {
  return {
    id: "src-1",
    source: "jsearch",
    name: "Python remote",
    config: {},
    is_active: true,
    fetch_interval_minutes: 1440,
    last_fetched_at: null,
    last_success_at: null,
    last_error_at: null,
    last_error_message: null,
    consecutive_failures: 0,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: "2026-05-01T00:00:00Z",
    ...overrides,
  };
}

describe("DiscoveredJobCard — source-name badge", () => {
  it("shows no source badge when discovery_source_id is null", () => {
    renderInRouter(
      <DiscoveredJobCard onShowPeople={onShowPeople}
        job={makeJob({ discovery_source_id: null })}
        sources={[makeSource()]}
      />,
    );
    expect(screen.queryByTestId("source-name-badge")).toBeNull();
  });

  it("shows no source badge when sources list is empty (default)", () => {
    renderInRouter(
      <DiscoveredJobCard onShowPeople={onShowPeople}
        job={makeJob({ discovery_source_id: "src-1" })}
      />,
    );
    expect(screen.queryByTestId("source-name-badge")).toBeNull();
  });

  it("shows the source name badge when discovery_source_id matches a source", () => {
    renderInRouter(
      <DiscoveredJobCard onShowPeople={onShowPeople}
        job={makeJob({ discovery_source_id: "src-1" })}
        sources={[makeSource({ id: "src-1", name: "Python remote" })]}
      />,
    );
    const badge = screen.getByTestId("source-name-badge");
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveTextContent("Python remote");
  });

  it("falls back to source.source when source name is empty", () => {
    renderInRouter(
      <DiscoveredJobCard onShowPeople={onShowPeople}
        job={makeJob({ discovery_source_id: "src-1" })}
        sources={[makeSource({ id: "src-1", name: "", source: "jsearch" })]}
      />,
    );
    expect(screen.getByTestId("source-name-badge")).toHaveTextContent("jsearch");
  });

  it("shows no badge when discovery_source_id does not match any source", () => {
    renderInRouter(
      <DiscoveredJobCard onShowPeople={onShowPeople}
        job={makeJob({ discovery_source_id: "unknown-id" })}
        sources={[makeSource({ id: "src-1" })]}
      />,
    );
    expect(screen.queryByTestId("source-name-badge")).toBeNull();
  });
});

describe("DiscoveredJobCard — people", () => {
  it("links the posting's company, then opens its people with the posting's role", async () => {
    linkCompany.mockReturnValue({ unwrap: () => Promise.resolve({ id: "co-1", name: "Acme Corp" }) });
    renderInRouter(<DiscoveredJobCard onShowPeople={onShowPeople} job={makeJob()} />);

    fireEvent.click(screen.getByRole("button", { name: "People" }));

    await waitFor(() => expect(onShowPeople).toHaveBeenCalledWith({ companyId: "co-1", companyName: "Acme Corp", roleTitle: "Senior Backend Engineer" }));
    expect(linkCompany).toHaveBeenCalledWith("job-1");
  });

  it("says so, and opens nothing, when the company can't be linked", async () => {
    onShowPeople.mockClear();
    linkCompany.mockReturnValue({ unwrap: () => Promise.reject(new Error("offline")) });
    renderInRouter(<DiscoveredJobCard onShowPeople={onShowPeople} job={makeJob()} />);

    fireEvent.click(screen.getByRole("button", { name: "People" }));

    await waitFor(() => expect(showError).toHaveBeenCalled());
    expect(onShowPeople).not.toHaveBeenCalled();
  });
});

describe("DiscoveredJobCard — salary currency", () => {
  it("shows a dollar sign for USD", () => {
    renderInRouter(<DiscoveredJobCard onShowPeople={onShowPeople} job={makeJob({ salary_min: 50000, salary_currency: "USD", salary_period: "annual" })} />);
    expect(screen.getByText("$50,000+ / year")).toBeInTheDocument();
  });

  it("shows the plain number, not a dollar amount, when the currency is unknown", () => {
    renderInRouter(<DiscoveredJobCard onShowPeople={onShowPeople} job={makeJob({ salary_min: 50000, salary_currency: null, salary_period: "annual" })} />);
    expect(screen.getByText("50,000+ / year")).toBeInTheDocument();
    expect(screen.queryByText(/\$/)).toBeNull();
  });
});
