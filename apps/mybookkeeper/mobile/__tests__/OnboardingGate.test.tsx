import { ONBOARDING_MESSAGES } from "@mybookkeeper/api-client/constants/onboarding";
import api from "@platform/core/lib/api";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Text } from "react-native";
import { ONBOARDING_TEST_IDS } from "../src/constants/onboarding";
import OnboardingGate from "../src/features/onboarding/OnboardingGate";
import WorkspaceGate from "../src/features/workspace/WorkspaceGate";
import { serveOnboarding, type OnboardingServerOptions } from "../test-support/onboardingServer";
import { queriesSettled } from "../test-support/queriesSettled";
import { renderScreen, resetSignedInStore } from "../test-support/renderScreen";

jest.mock("expo-router", () => ({ router: { navigate: jest.fn(), replace: jest.fn() } }));
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const originalAdapter = api.defaults.adapter;

beforeEach(() => {
  resetSignedInStore();
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
});

async function open(options: OnboardingServerOptions) {
  const server = serveOnboarding(options);
  await renderScreen(
    <WorkspaceGate>
      <OnboardingGate>
        <Text>The app</Text>
      </OnboardingGate>
    </WorkspaceGate>,
  );
  return server;
}

const profileReads = (server: { requests: { url?: string }[] }) => server.requests.filter((request) => request.url === "/tax-profile");

describe("who gets the first-time tax questions after signing in", () => {
  it.each(["owner", "admin"] as const)("an %s of an unanswered workspace gets them instead of the app", async (role) => {
    await open({ role });
    expect(await screen.findByTestId(ONBOARDING_TEST_IDS.screen)).toBeOnTheScreen();
    expect(screen.queryByText("The app")).toBeNull();
  });

  it("an owner of an answered workspace goes straight to the app", async () => {
    const server = await open({ role: "owner", completed: true });
    await waitFor(() => expect(profileReads(server)).toHaveLength(1));
    await queriesSettled();
    expect(screen.getByText("The app")).toBeOnTheScreen();
    expect(screen.queryByTestId(ONBOARDING_TEST_IDS.screen)).toBeNull();
  });

  it.each(["user", "viewer"] as const)("a %s isn't asked, since they can't answer them, and the profile isn't read", async (role) => {
    const server = await open({ role });
    expect(await screen.findByText("The app")).toBeOnTheScreen();
    await queriesSettled();
    expect(profileReads(server)).toHaveLength(0);
    expect(screen.queryByTestId(ONBOARDING_TEST_IDS.screen)).toBeNull();
  });

  it("doesn't hold the app up while the profile loads", async () => {
    await open({ role: "owner", profileReply: "never" });
    expect(await screen.findByText("The app")).toBeOnTheScreen();
  });

  it.each([
    ["can't be read", { status: 500 }],
    ["gets no answer, offline", "offline" as const],
  ])("lets the owner in when the profile %s", async (_case, profileReply) => {
    const server = await open({ role: "owner", profileReply });
    await waitFor(() => expect(profileReads(server).length).toBeGreaterThan(0));
    await queriesSettled();
    expect(screen.getByText("The app")).toBeOnTheScreen();
  });

  it("lets them into the app as soon as the answers are saved", async () => {
    const server = await open({ role: "owner" });
    await screen.findByTestId(ONBOARDING_TEST_IDS.screen);
    await fireEvent.press(screen.getByRole("checkbox", { name: "Rental Properties" }));
    await fireEvent.press(screen.getByTestId(ONBOARDING_TEST_IDS.next));
    await fireEvent.press(screen.getByRole("radio", { name: "Single" }));
    await fireEvent.press(screen.getByTestId(ONBOARDING_TEST_IDS.next));
    await fireEvent.press(screen.getByTestId(ONBOARDING_TEST_IDS.next));

    expect(await screen.findByText("The app")).toBeOnTheScreen();
    expect(screen.queryByTestId(ONBOARDING_TEST_IDS.screen)).toBeNull();
    expect(screen.getByText(ONBOARDING_MESSAGES.success)).toBeOnTheScreen();
    expect(server.posts).toHaveLength(1);
  });

  it("keeps them on the questions when saving fails", async () => {
    await open({ role: "owner", completeReply: { status: 500 } });
    await screen.findByTestId(ONBOARDING_TEST_IDS.screen);
    await fireEvent.press(screen.getByRole("checkbox", { name: "Rental Properties" }));
    await fireEvent.press(screen.getByTestId(ONBOARDING_TEST_IDS.next));
    await fireEvent.press(screen.getByRole("radio", { name: "Single" }));
    await fireEvent.press(screen.getByTestId(ONBOARDING_TEST_IDS.next));
    await fireEvent.press(screen.getByTestId(ONBOARDING_TEST_IDS.next));

    expect(await screen.findByText(ONBOARDING_MESSAGES.failure)).toBeOnTheScreen();
    expect(screen.getByTestId(ONBOARDING_TEST_IDS.screen)).toBeOnTheScreen();
    expect(screen.queryByText("The app")).toBeNull();
  });
});
