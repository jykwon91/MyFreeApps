import { ONBOARDING_MESSAGES } from "@mybookkeeper/api-client/constants/onboarding";
import api from "@platform/core/lib/api";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { BackHandler } from "react-native";
import { ONBOARDING_TEST_IDS } from "../src/constants/onboarding";
import OnboardingScreen from "../src/features/onboarding/OnboardingScreen";
import { serveOnboarding } from "../test-support/onboardingServer";
import { renderScreen, resetSignedInStore } from "../test-support/renderScreen";

jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const originalAdapter = api.defaults.adapter;

beforeEach(() => {
  resetSignedInStore();
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  jest.restoreAllMocks();
});

const next = () => screen.getByTestId(ONBOARDING_TEST_IDS.next);
const sent = (index = 0) => JSON.parse(String(serverPosts()[index].data));
let serverPosts: () => { data?: unknown }[] = () => [];

async function show(onFinished?: () => void) {
  await renderScreen(<OnboardingScreen onFinished={onFinished} />);
}

async function answerAll() {
  await fireEvent.press(screen.getByRole("checkbox", { name: "Rental Properties" }));
  await fireEvent.press(screen.getByRole("checkbox", { name: "Investments" }));
  await fireEvent.press(next());
  await fireEvent.press(screen.getByRole("radio", { name: "Head of Household" }));
  await fireEvent.press(next());
  await fireEvent.press(screen.getByRole("button", { name: ONBOARDING_MESSAGES.increase }));
  await fireEvent.press(screen.getByRole("button", { name: ONBOARDING_MESSAGES.increase }));
}

describe("the first-time tax questions", () => {
  beforeEach(() => {
    const server = serveOnboarding();
    serverPosts = () => server.posts;
  });

  it("starts on step 1 of 3 with every tax situation as a checkbox and Next off until one is picked", async () => {
    await show();
    expect(screen.getByTestId(ONBOARDING_TEST_IDS.stepCounter)).toHaveTextContent("Step 1 of 3 · Your situation");
    for (const label of ["Rental Properties", "Self-Employment", "W-2 Employment", "Investments"]) {
      expect(screen.getByRole("checkbox", { name: label })).not.toBeChecked();
    }
    expect(screen.getByText(ONBOARDING_MESSAGES.situationHint)).toBeOnTheScreen();
    expect(next()).toBeDisabled();
    expect(screen.queryByTestId(ONBOARDING_TEST_IDS.back)).toBeNull();
  });

  it("picks and unpicks situations, and Next follows whether any is picked", async () => {
    await show();
    const rental = screen.getByRole("checkbox", { name: "Rental Properties" });
    await fireEvent.press(rental);
    expect(rental).toBeChecked();
    expect(next()).toBeEnabled();
    expect(screen.queryByText(ONBOARDING_MESSAGES.situationHint)).toBeNull();
    await fireEvent.press(rental);
    expect(rental).not.toBeChecked();
    expect(next()).toBeDisabled();
  });

  it("asks for one filing status, with Next off until it's picked", async () => {
    await show();
    await fireEvent.press(screen.getByRole("checkbox", { name: "W-2 Employment" }));
    await fireEvent.press(next());
    expect(screen.getByTestId(ONBOARDING_TEST_IDS.stepCounter)).toHaveTextContent("Step 2 of 3 · Filing status");
    expect(next()).toBeDisabled();
    await fireEvent.press(screen.getByRole("radio", { name: "Single" }));
    await fireEvent.press(screen.getByRole("radio", { name: "Married Filing Jointly" }));
    expect(screen.getByRole("radio", { name: "Married Filing Jointly" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Single" })).not.toBeChecked();
    expect(next()).toBeEnabled();
  });

  it("goes back a step with Back, keeping the answers", async () => {
    await show();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Self-Employment" }));
    await fireEvent.press(next());
    await fireEvent.press(screen.getByTestId(ONBOARDING_TEST_IDS.back));
    expect(screen.getByTestId(ONBOARDING_TEST_IDS.stepCounter)).toHaveTextContent(/^Step 1 of 3 · Your situation$/);
    expect(screen.getByRole("checkbox", { name: "Self-Employment" })).toBeChecked();
  });

  it("goes back a step with Android's back button, and leaves it alone on the first step", async () => {
    let handler: Parameters<typeof BackHandler.addEventListener>[1] | undefined;
    const remove = jest.fn();
    jest.spyOn(BackHandler, "addEventListener").mockImplementation((_event, callback) => {
      handler = callback;
      return { remove };
    });
    await show();
    expect(handler).toBeUndefined();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Investments" }));
    await fireEvent.press(next());
    let handled: boolean | null | undefined;
    await act(async () => {
      handled = handler?.({ type: "hardwareBackPress", timeStamp: 0 });
    });
    expect(handled).toBe(true);
    expect(screen.getByTestId(ONBOARDING_TEST_IDS.stepCounter)).toHaveTextContent(/^Step 1 of 3 · Your situation$/);
    expect(remove).toHaveBeenCalled();
  });

  it("counts dependents from 0 to 20 and can finish with none", async () => {
    await show();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Investments" }));
    await fireEvent.press(next());
    await fireEvent.press(screen.getByRole("radio", { name: "Single" }));
    await fireEvent.press(next());
    const decrease = screen.getByRole("button", { name: ONBOARDING_MESSAGES.decrease });
    const increase = screen.getByRole("button", { name: ONBOARDING_MESSAGES.increase });
    expect(screen.getByTestId(ONBOARDING_TEST_IDS.dependentsCount, { includeHiddenElements: true })).toHaveTextContent("0");
    expect(screen.getByText("No dependents")).toBeOnTheScreen();
    expect(decrease).toBeDisabled();
    expect(next()).toBeEnabled();
    expect(next()).toHaveTextContent(ONBOARDING_MESSAGES.finish);
    await fireEvent.press(increase);
    expect(screen.getByText("1 dependent")).toBeOnTheScreen();
    expect(increase).toHaveAccessibilityValue({ text: "1 dependent" });
    for (let i = 1; i < 20; i += 1) await fireEvent.press(increase);
    expect(screen.getByText("20 dependents")).toBeOnTheScreen();
    expect(increase).toBeDisabled();
    await fireEvent.press(decrease);
    expect(screen.getByText("19 dependents")).toBeOnTheScreen();
  });

  it("sends the answers, says so and calls onFinished", async () => {
    const onFinished = jest.fn();
    await show(onFinished);
    await answerAll();
    await fireEvent.press(next());
    await waitFor(() => expect(onFinished).toHaveBeenCalled());
    expect(serverPosts()).toHaveLength(1);
    expect(sent()).toEqual({ tax_situations: ["rental_property", "investment"], filing_status: "head_of_household", dependents_count: 2 });
    expect(await screen.findByText(ONBOARDING_MESSAGES.success)).toBeOnTheScreen();
  });
});

describe("finishing the tax questions", () => {
  it("shows Setting up... and holds the controls the moment Finish is tapped", async () => {
    const server = serveOnboarding({ completeReply: "never" });
    serverPosts = () => server.posts;
    await show();
    await answerAll();
    await fireEvent.press(next());
    expect(next()).toHaveTextContent(ONBOARDING_MESSAGES.finishing);
    expect(next()).toBeDisabled();
    expect(screen.getByTestId(ONBOARDING_TEST_IDS.back)).toBeDisabled();
    expect(screen.getByRole("button", { name: ONBOARDING_MESSAGES.increase })).toBeDisabled();
  });

  it.each([
    ["a server error", { status: 500 }],
    ["a refusal", { status: 403 }],
    ["no connection", "offline" as const],
  ])("on %s, says so and lets them try again", async (_case, reply) => {
    const onFinished = jest.fn();
    const server = serveOnboarding({ completeReply: reply });
    serverPosts = () => server.posts;
    await show(onFinished);
    await answerAll();
    await fireEvent.press(next());
    expect(await screen.findByText(ONBOARDING_MESSAGES.failure)).toBeOnTheScreen();
    expect(onFinished).not.toHaveBeenCalled();
    expect(next()).toBeEnabled();
    expect(screen.getByText("2 dependents")).toBeOnTheScreen();

    server.setCompleteReply({ status: 200 });
    await fireEvent.press(next());
    await waitFor(() => expect(onFinished).toHaveBeenCalled());
    expect(server.posts).toHaveLength(2);
  });
});
