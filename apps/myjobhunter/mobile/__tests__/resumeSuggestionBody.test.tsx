import { render, screen } from "@testing-library/react-native";
import { RESUME_MESSAGES as MESSAGES } from "../src/constants/resume";
import ResumeSuggestionBody from "../src/features/resume/ResumeSuggestionBody";

const props = {
  clarifyingQuestion: null,
  proposal: null,
  rationale: null,
  isRegenerating: false,
  canForce: false,
  onForce: async () => undefined,
  isForcing: false,
};

describe("suggestion body with no suggestion", () => {
  it("says it is working only while a generation is in flight", async () => {
    await render(<ResumeSuggestionBody {...props} isPending />);
    expect(screen.getByText(MESSAGES.thinking)).toBeTruthy();
  });

  it("says there is no suggestion yet, not a wait, when nothing is on its way", async () => {
    await render(<ResumeSuggestionBody {...props} isPending={false} />);
    expect(screen.queryByText(MESSAGES.thinking)).toBeNull();
    expect(screen.getByText(MESSAGES.noSuggestion)).toBeTruthy();
  });
});
