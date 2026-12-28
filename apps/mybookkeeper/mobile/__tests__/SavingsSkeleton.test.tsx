import { SAVINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/savingsMessages";
import api from "@platform/core/lib/api";
import { SHOWN } from "@platform/mobile/test-support/shown";
import { act, screen, waitFor, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { SAVINGS_SKELETON_IDEA_ROWS, SAVINGS_SKELETON_SUMMARY_ROWS } from "../src/constants/savings";
import SavingsScreen from "../src/features/savings/SavingsScreen";
import { startSavingsServer } from "../test-support/savingsServer";
import { renderScreen, resetSignedInStore } from "../test-support/renderScreen";

jest.mock("expo-router", () => ({
  useIsFocused: () => false,
  useFocusEffect: () => undefined,
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));

const originalAdapter = api.defaults.adapter;

beforeEach(() => {
  resetSignedInStore();
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  jest.restoreAllMocks();
});

/** Every testID in the rendered tree, in reading order. */
function testIdsInOrder(): string[] {
  const found: string[] = [];
  const walk = (node: unknown): void => {
    if (node === null || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(walk);
    const { props, children } = node as { props?: { testID?: string }; children?: unknown };
    if (props?.testID) found.push(props.testID);
    walk(children);
  };
  walk(screen.toJSON());
  return found;
}

function card(testID: string) {
  const { gap, padding, borderWidth } = StyleSheet.flatten(screen.getAllByTestId(testID, SHOWN)[0].props.style);
  return { gap, padding, borderWidth };
}

describe("the savings skeleton", () => {
  it("has the loaded screen's blocks in its order and its summary rows, and its cards have the same border, padding and gap", async () => {
    const server = startSavingsServer();
    server.holdReads();
    await renderScreen(<SavingsScreen />);
    await screen.findByTestId("savings-skeleton");
    const blocks = (ids: Record<string, string>) => testIdsInOrder().filter((id) => id in ids).map((id) => ids[id]);
    const skeletonBlocks = blocks({ "savings-skeleton-summary": "summary", "savings-skeleton-controls": "controls", "savings-skeleton-chips": "chips" });
    expect(screen.getAllByTestId("savings-skeleton-summary-row", SHOWN)).toHaveLength(SAVINGS_SKELETON_SUMMARY_ROWS.length);
    expect(screen.getAllByTestId("savings-skeleton-idea", SHOWN)).toHaveLength(SAVINGS_SKELETON_IDEA_ROWS.length);
    const skeletonChips = screen.getAllByTestId("savings-skeleton-chip", SHOWN).length;
    const skeletonCards = { summary: card("savings-skeleton-summary"), idea: card("savings-skeleton-idea") };
    const skeletonControlsGap = StyleSheet.flatten(screen.getByTestId("savings-skeleton-controls", SHOWN).props.style).gap;

    await act(async () => server.releaseReads());
    await screen.findByTestId("savings-body");
    expect(blocks({ "savings-summary": "summary", "savings-controls": "controls", "savings-filter": "chips" })).toEqual(skeletonBlocks);
    expect(skeletonBlocks).toEqual(["summary", "controls", "chips"]);
    // "All" and two categories: what the fixture's ideas give, and the usual shape of the row.
    expect(within(screen.getByTestId("savings-filter")).getAllByRole("radio")).toHaveLength(skeletonChips);
    expect([MSG.lastResearched, MSG.nextResearch].map((label) => screen.getAllByText(label)).flat()).toHaveLength(SAVINGS_SKELETON_SUMMARY_ROWS.length);
    expect({ summary: card("savings-summary"), idea: card("savings-idea-i1") }).toEqual(skeletonCards);
    expect(StyleSheet.flatten(screen.getByTestId("savings-controls").props.style).gap).toBe(skeletonControlsGap);
  });

  it("has a controls block for a member who can write", async () => {
    const server = startSavingsServer();
    server.holdReads();
    await renderScreen(<SavingsScreen />);
    await screen.findByTestId("savings-skeleton");
    expect(screen.getByTestId("savings-skeleton-controls", SHOWN)).toBeTruthy();
    await act(async () => server.releaseReads());
    await screen.findByTestId("savings-body");
  });

  it("has no controls block for a viewer, who is shown none once loaded", async () => {
    const server = startSavingsServer();
    server.role = "viewer";
    server.holdReads();
    await renderScreen(<SavingsScreen />);
    await screen.findByTestId("savings-skeleton");
    await waitFor(() => expect(screen.queryByTestId("savings-skeleton-controls", SHOWN)).toBeNull());
    expect(screen.getByTestId("savings-skeleton-summary", SHOWN)).toBeTruthy();
    await act(async () => server.releaseReads());
    await screen.findByTestId("savings-body");
    expect(screen.queryByTestId("savings-controls")).toBeNull();
  });
});
