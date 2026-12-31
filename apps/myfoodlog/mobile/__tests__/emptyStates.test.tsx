import { serve } from "@platform/mobile/test-support/fakeServer";
import { screen } from "@testing-library/react-native";
import NowScreen from "../src/features/now/NowScreen";
import PlacesScreen from "../src/features/places/PlacesScreen";
import { renderScreen, resetScreenStore } from "./support/renderScreen";

jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock("../src/lib/session", () => jest.requireActual("./support/mockSession").MOCK_SESSION);

describe("the first tabs, before any visit exists", () => {
  afterEach(resetScreenStore);

  it("Now offers Log a visit and says nothing is logged yet", async () => {
    serve({ "GET /visits": () => ({ status: 200, data: { items: [], next_cursor: null } }) });
    await renderScreen(<NowScreen />);
    expect(await screen.findByRole("header", { name: "Nothing logged yet" })).toBeTruthy();
    expect(screen.getByText("Log a visit")).toBeTruthy();
  });

  it("Places says no places yet", async () => {
    serve({ "GET /places": () => ({ status: 200, data: { items: [], next_cursor: null } }) });
    await renderScreen(<PlacesScreen />);
    expect(await screen.findByRole("header", { name: "No places yet" })).toBeTruthy();
  });
});
