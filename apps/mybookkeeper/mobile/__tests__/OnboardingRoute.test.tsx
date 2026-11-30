import api from "@platform/core/lib/api";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import OnboardingRoute from "../app/(app)/onboarding";
import { ONBOARDING_TEST_IDS } from "../src/constants/onboarding";
import { serveOnboarding } from "../test-support/onboardingServer";
import { renderScreen, resetSignedInStore } from "../test-support/renderScreen";

const mockReplace = jest.fn();
jest.mock("expo-router", () => ({ router: { replace: (path: string) => mockReplace(path) } }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const originalAdapter = api.defaults.adapter;

beforeEach(() => {
  resetSignedInStore();
  mockReplace.mockClear();
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
});

describe("the /onboarding route", () => {
  it("goes home once the answers are saved, as the website does", async () => {
    serveOnboarding();
    await renderScreen(<OnboardingRoute />);
    await fireEvent.press(screen.getByRole("checkbox", { name: "Self-Employment" }));
    await fireEvent.press(screen.getByTestId(ONBOARDING_TEST_IDS.next));
    await fireEvent.press(screen.getByRole("radio", { name: "Single" }));
    await fireEvent.press(screen.getByTestId(ONBOARDING_TEST_IDS.next));
    await fireEvent.press(screen.getByTestId(ONBOARDING_TEST_IDS.next));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/"));
  });
});
