import { ONBOARDING_MESSAGES } from "@mybookkeeper/api-client/constants/onboarding";
import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { CanceledError } from "axios";
import { AccessibilityInfo, BackHandler } from "react-native";
import { ONBOARDING_TEST_IDS } from "../src/constants/onboarding";
import OnboardingScreen from "../src/features/onboarding/OnboardingScreen";
import { store } from "../src/lib/store";
import { withFakeSession } from "../test-support/fakeSession";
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

async function show() {
  await renderScreen(withFakeSession(<OnboardingScreen />));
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

  it("sends the answers and says so", async () => {
    await show();
    await answerAll();
    await fireEvent.press(next());
    expect(await screen.findByText(ONBOARDING_MESSAGES.success)).toBeOnTheScreen();
    expect(serverPosts()).toHaveLength(1);
    expect(sent()).toEqual({ tax_situations: ["rental_property", "investment"], filing_status: "head_of_household", dependents_count: 2 });
  });

  it("tells a screen reader which step it's on after Next and Back, not on opening", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    announce.mockClear();
    await show();
    expect(announce).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Investments" }));
    await fireEvent.press(next());
    expect(announce).toHaveBeenLastCalledWith("Step 2 of 3 · Filing status");
    await fireEvent.press(screen.getByTestId(ONBOARDING_TEST_IDS.back));
    expect(announce).toHaveBeenLastCalledWith("Step 1 of 3 · Your situation");
  });

  it("lets a screen reader swipe the dependents count up and down, within 0 to 20", async () => {
    await show();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Investments" }));
    await fireEvent.press(next());
    await fireEvent.press(screen.getByRole("radio", { name: "Single" }));
    await fireEvent.press(next());
    const count = screen.getByRole("adjustable", { name: ONBOARDING_MESSAGES.dependentsQuestion });
    expect(count).toHaveAccessibilityValue({ text: "No dependents" });
    await fireEvent(count, "accessibilityAction", { nativeEvent: { actionName: "decrement" } });
    expect(count).toHaveAccessibilityValue({ text: "No dependents" });
    await fireEvent(count, "accessibilityAction", { nativeEvent: { actionName: "increment" } });
    await fireEvent(count, "accessibilityAction", { nativeEvent: { actionName: "increment" } });
    expect(screen.getByRole("adjustable", { name: ONBOARDING_MESSAGES.dependentsQuestion })).toHaveAccessibilityValue({ text: "2 dependents" });
    await fireEvent(count, "accessibilityAction", { nativeEvent: { actionName: "decrement" } });
    expect(screen.getByText("1 dependent")).toBeOnTheScreen();
  });

  it("names the workspace only when there's more than one", async () => {
    await show();
    expect(screen.queryByTestId(ONBOARDING_TEST_IDS.workspaceName)).toBeNull();
  });
});

describe("which workspace the questions are for", () => {
  it("names it when there's another the answers could be for", async () => {
    serveOnboarding({ others: [{ id: "w2", name: "Lake House", role: "owner", completed: true }] });
    await show();
    expect(await screen.findByTestId(ONBOARDING_TEST_IDS.workspaceName)).toHaveTextContent("For Mine");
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
    ["a server error", { status: 500 }, ONBOARDING_MESSAGES.failure],
    ["a refusal", { status: 403 }, ONBOARDING_MESSAGES.failure],
    ["no connection", "offline" as const, ONBOARDING_MESSAGES.offline],
  ])("on %s, says so, keeps the answers and lets them try again", async (_case, reply, message) => {
    const server = serveOnboarding({ completeReply: reply });
    serverPosts = () => server.posts;
    await show();
    await answerAll();
    await fireEvent.press(next());
    expect(await screen.findByText(message)).toBeOnTheScreen();
    expect(next()).toBeEnabled();
    expect(screen.getByText("2 dependents")).toBeOnTheScreen();

    server.setCompleteReply({ status: 200 });
    await fireEvent.press(next());
    expect(await screen.findByText(ONBOARDING_MESSAGES.success)).toBeOnTheScreen();
    expect(server.posts).toHaveLength(2);
  });

  it.each([
    ["the API client cancels it because the sign-in changed", () => {
      api.defaults.adapter = () => Promise.reject(new CanceledError());
    }, async () => {}],
    ["a cache reset aborts it", () => {}, async () => {
      await act(async () => {
        store.dispatch(baseApi.util.resetApiState());
      });
    }],
  ])("says nothing when %s", async (_case, beforeSending, whileSending) => {
    const server = serveOnboarding({ completeReply: "never" });
    serverPosts = () => server.posts;
    await show();
    await answerAll();
    beforeSending();
    await fireEvent.press(next());
    await whileSending();

    await waitFor(() => expect(next()).toBeEnabled());
    expect(screen.queryByText(ONBOARDING_MESSAGES.failure)).toBeNull();
    expect(screen.queryByText(ONBOARDING_MESSAGES.offline)).toBeNull();
  });
});
