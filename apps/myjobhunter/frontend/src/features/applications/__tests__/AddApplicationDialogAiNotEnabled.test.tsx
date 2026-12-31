/**
 * Reading a job link needs AI, so for a user outside private testing the Add application dialog says
 * so and reads nothing (typed, pasted, or Enter), while typing a company by hand still works.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AI_REFUSAL_MESSAGES } from "@myjobhunter/api-client/constants/aiRefusalMessages";
import AddApplicationDialog from "../AddApplicationDialog";

let aiEnabled = false;
vi.mock("@/hooks/useAiEnabled", () => ({ useAiEnabled: () => aiEnabled }));

const extractMock = vi.fn();

vi.mock("@myjobhunter/api-client/store/companiesApi", () => ({
  useListCompaniesQuery: () => ({ data: { items: [], total: 0 }, isLoading: false, isError: false }),
  useLazyListCompaniesQuery: () => [vi.fn(() => ({ unwrap: () => Promise.resolve({ items: [], total: 0 }) }))],
  useCreateCompanyMutation: () => [vi.fn(), { isLoading: false }],
}));

vi.mock("@myjobhunter/api-client/hooks/useStartCompanyResearch", () => ({ useStartCompanyResearch: () => vi.fn() }));

vi.mock("@myjobhunter/api-client/store/applicationsApi", () => ({
  useCreateApplicationMutation: () => [vi.fn(), { isLoading: false }],
  useParseJobDescriptionMutation: () => [vi.fn(), { isLoading: false }],
  useExtractJdFromUrlMutation: () => [extractMock, { isLoading: false }],
}));

vi.mock("@radix-ui/react-dialog", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@radix-ui/react-dialog")>();
  return { ...actual, Portal: ({ children }: { children: React.ReactNode }) => children };
});

const LINK = "https://jobs.example.com/posting/123";

describe("AddApplicationDialog — link step without AI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    aiEnabled = false;
  });

  it("says why, disables Auto-fill, and reads nothing on paste or Enter", async () => {
    const user = userEvent.setup();
    render(<AddApplicationDialog open onOpenChange={vi.fn()} />);
    const field = screen.getByLabelText(/job posting url/i);

    expect(screen.getByRole("status")).toHaveTextContent(AI_REFUSAL_MESSAGES.ai_not_enabled);
    await user.click(field);
    await user.paste(LINK);
    expect(field).toHaveValue(LINK);
    await user.type(field, "{Enter}");

    expect(screen.getByRole("button", { name: /auto-fill/i })).toBeDisabled();
    expect(extractMock).not.toHaveBeenCalled();
  });

  it("still offers typing a company by hand", async () => {
    const user = userEvent.setup();
    render(<AddApplicationDialog open onOpenChange={vi.fn()} />);
    await user.click(screen.getByText(/adding manually\? type a company name/i));
    expect(screen.getByLabelText(/company name/i)).toBeEnabled();
  });

  it("reads a pasted link straight away, with no notice, when AI is open to the user", async () => {
    aiEnabled = true;
    extractMock.mockReturnValue({ unwrap: () => new Promise(() => undefined), abort: vi.fn() });
    const user = userEvent.setup();
    render(<AddApplicationDialog open onOpenChange={vi.fn()} />);

    expect(screen.queryByText(AI_REFUSAL_MESSAGES.ai_not_enabled)).toBeNull();
    await user.click(screen.getByLabelText(/job posting url/i));
    await user.paste(LINK);
    expect(extractMock).toHaveBeenCalledWith({ url: LINK });
  });
});
