import { ONBOARDING_MESSAGES } from "@mybookkeeper/api-client/constants/onboarding";
import { ORGANIZATION_HEADER } from "@platform/core/constants/organizationHeader";
import api from "@platform/core/lib/api";
import { resetFakeFiles } from "@platform/mobile/test-support/fakeFileSystem";
import { File, Paths } from "expo-file-system";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Text } from "react-native";
import { ONBOARDED_WORKSPACES_FILE, ONBOARDING_TEST_IDS } from "../src/constants/onboarding";
import { saveWorkspace } from "../src/features/workspace/savedWorkspace";
import { WORKSPACE_MESSAGES } from "../src/constants/workspace";
import OnboardingGate from "../src/features/onboarding/OnboardingGate";
import WorkspaceGate from "../src/features/workspace/WorkspaceGate";
import { session } from "../src/lib/session";
import { isOnboardingRemembered } from "../src/features/onboarding/onboardedWorkspaces";
import { withFakeSession } from "../test-support/fakeSession";
import { serveOnboarding, type OnboardingServer, type OnboardingServerOptions } from "../test-support/onboardingServer";
import { queriesSettled } from "../test-support/queriesSettled";
import { renderScreen, resetSignedInStore } from "../test-support/renderScreen";

const mockNavigate = jest.fn();
jest.mock("expo-router", () => ({ router: { navigate: (path: string) => mockNavigate(path), replace: jest.fn() } }));
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const originalAdapter = api.defaults.adapter;
const signOut = jest.fn();
const appRendered = jest.fn();
const EMAIL = "me@example.com";

beforeEach(() => {
  resetFakeFiles([]);
  resetSignedInStore();
  jest.spyOn(session, "getState").mockReturnValue({ status: "signedIn", email: EMAIL } as never);
  signOut.mockReset().mockResolvedValue({ serverReached: true });
  mockNavigate.mockReset();
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  jest.restoreAllMocks();
});

/** Stands in for the app's screens, and notes every time it's drawn. */
function TheApp() {
  appRendered();
  return <Text>The app</Text>;
}

async function open(options: OnboardingServerOptions) {
  const server = serveOnboarding(options);
  await renderScreen(
    withFakeSession(
      <WorkspaceGate>
        <OnboardingGate>
          <TheApp />
        </OnboardingGate>
      </WorkspaceGate>,
      signOut,
    ),
  );
  return server;
}

const profileReads = (server: OnboardingServer) => server.requests.filter((request) => request.url === "/tax-profile");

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

  it("shows an owner a skeleton, never the app, while the profile loads, then the questions", async () => {
    appRendered.mockClear();
    await open({ role: "owner" });
    expect(await screen.findByTestId(ONBOARDING_TEST_IDS.screen)).toBeOnTheScreen();
    expect(appRendered).not.toHaveBeenCalled();
  });

  it("keeps the skeleton up for as long as the profile takes", async () => {
    await open({ role: "owner", profileReply: "never" });
    expect(await screen.findByTestId(ONBOARDING_TEST_IDS.skeleton)).toBeOnTheScreen();
    expect(screen.queryByText("The app")).toBeNull();
  });

  it("doesn't hold a viewer up, since they're never asked", async () => {
    await open({ role: "viewer", profileReply: "never" });
    expect(await screen.findByText("The app")).toBeOnTheScreen();
    expect(screen.queryByTestId(ONBOARDING_TEST_IDS.skeleton)).toBeNull();
  });

  it("remembers on this phone that a workspace is answered", async () => {
    await open({ role: "owner", completed: true });
    await screen.findByText("The app");
    await waitFor(() => expect(isOnboardingRemembered("w1")).toBe(true));
  });

  it("opens a workspace remembered as answered at once, without reading the profile", async () => {
    new File(Paths.document, ONBOARDED_WORKSPACES_FILE).writeSync(JSON.stringify({ owner: EMAIL, workspaceIds: ["w1"] }));
    const server = await open({ role: "owner", completed: false, profileReply: "never" });
    expect(await screen.findByText("The app")).toBeOnTheScreen();
    expect(screen.queryByTestId(ONBOARDING_TEST_IDS.skeleton)).toBeNull();
    await queriesSettled();
    expect(profileReads(server)).toHaveLength(0);
  });

  it("doesn't remember a workspace that's still unanswered", async () => {
    await open({ role: "owner" });
    await screen.findByTestId(ONBOARDING_TEST_IDS.screen);
    expect(isOnboardingRemembered("w1")).toBe(false);
  });

  it.each([
    ["isn't JSON", "not json"],
    ["has no list", JSON.stringify({ owner: EMAIL })],
    ["lists something other than ids", JSON.stringify({ owner: EMAIL, workspaceIds: [1, null] })],
  ])("treats a remembered list that %s as empty", async (_case, contents) => {
    new File(Paths.document, ONBOARDED_WORKSPACES_FILE).writeSync(contents);
    expect(isOnboardingRemembered("w1")).toBe(false);
    await open({ role: "owner", profileReply: "never" });
    expect(await screen.findByTestId(ONBOARDING_TEST_IDS.skeleton)).toBeOnTheScreen();
  });

  it("opens a workspace opened offline at once, without waiting on the profile", async () => {
    saveWorkspace({ id: "w1", name: "Mine", org_role: "owner" });
    await open({ role: "owner", organizationsReply: "offline", profileReply: "never" });
    expect(await screen.findByText("The app")).toBeOnTheScreen();
    expect(screen.queryByTestId(ONBOARDING_TEST_IDS.skeleton)).toBeNull();
  });

  it("doesn't take another person's remembered workspaces", async () => {
    new File(Paths.document, ONBOARDED_WORKSPACES_FILE).writeSync(JSON.stringify({ owner: "someone@else.com", workspaceIds: ["w1"] }));
    await open({ role: "owner", profileReply: "never" });
    expect(await screen.findByTestId(ONBOARDING_TEST_IDS.skeleton)).toBeOnTheScreen();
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

describe("the way out of the first-time tax questions", () => {
  it("signs out from the questions, since More can't be reached there", async () => {
    await open({ role: "owner" });
    await fireEvent.press(await screen.findByTestId(ONBOARDING_TEST_IDS.signOut));
    expect(await screen.findByText("You're signed out.")).toBeOnTheScreen();
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it("offers no switch when there's only the one workspace", async () => {
    await open({ role: "owner" });
    await screen.findByTestId(ONBOARDING_TEST_IDS.signOut);
    expect(screen.queryByTestId(ONBOARDING_TEST_IDS.switchWorkspace)).toBeNull();
  });

  it.each([
    ["one that's answered", { id: "w2", name: "Answered", role: "owner", completed: true }, "Answered, Owner"],
    ["one where they can't answer them", { id: "w2", name: "Theirs", role: "viewer", completed: false }, "Theirs, Viewer"],
  ] as const)("switching to %s lets them into the app", async (_case, other, label) => {
    const server = await open({ role: "owner", others: [other] });
    await fireEvent.press(await screen.findByTestId(ONBOARDING_TEST_IDS.switchWorkspace));
    await fireEvent.press(screen.getByRole("radio", { name: label }));

    expect(await screen.findByText("The app")).toBeOnTheScreen();
    expect(screen.queryByTestId(ONBOARDING_TEST_IDS.screen)).toBeNull();
    expect(screen.getByText(WORKSPACE_MESSAGES.switched(other.name))).toBeOnTheScreen();
    expect(server.posts).toHaveLength(0);
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("asks again in another unanswered workspace, starting over, with a skeleton and never the app between", async () => {
    const server = await open({ role: "owner", others: [{ id: "w2", name: "Also new", role: "admin", completed: false }] });
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Rental Properties" }));
    expect(screen.getByTestId(ONBOARDING_TEST_IDS.workspaceName)).toHaveTextContent("For Mine");
    appRendered.mockClear();
    await fireEvent.press(screen.getByTestId(ONBOARDING_TEST_IDS.switchWorkspace));
    await fireEvent.press(screen.getByRole("radio", { name: "Also new, Admin" }));

    expect(screen.getByTestId(ONBOARDING_TEST_IDS.skeleton)).toBeOnTheScreen();
    expect(await screen.findByTestId(ONBOARDING_TEST_IDS.screen)).toBeOnTheScreen();
    expect(appRendered).not.toHaveBeenCalled();
    expect(profileReads(server).some((request) => request.headers?.[ORGANIZATION_HEADER] === "w2")).toBe(true);
    expect(screen.getByTestId(ONBOARDING_TEST_IDS.workspaceName)).toHaveTextContent("For Also new");
    expect(screen.getByRole("checkbox", { name: "Rental Properties" })).not.toBeChecked();
  });
});
