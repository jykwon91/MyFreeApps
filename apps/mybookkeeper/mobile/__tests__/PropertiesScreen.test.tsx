import { PROPERTIES_INFO_MESSAGE } from "@mybookkeeper/api-client/constants/propertiesInfo";
import { propertiesApi } from "@mybookkeeper/api-client/store/propertiesApi";
import type { Property } from "@mybookkeeper/api-client/types/property/property";
import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { SHOWING_LAST_LOADED_MESSAGE, ToastProvider } from "@platform/mobile";
import * as memorySecureStore from "@platform/mobile/test-support/memorySecureStore";
import { storedItems } from "@platform/mobile/test-support/memorySecureStore";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import type { AxiosAdapter } from "axios";
import { Provider } from "react-redux";
import { activityPeriodText } from "../src/features/properties/propertyDisplay";
import PropertiesScreen from "../src/features/properties/PropertiesScreen";
import { PROPERTIES_INFO_DISMISSED_KEY } from "../src/constants/properties";
import { store } from "../src/lib/store";

jest.mock("expo-secure-store", () => jest.requireActual("@platform/mobile/test-support/memorySecureStore"));
jest.mock("expo-router", () => ({ useIsFocused: () => false, useFocusEffect: () => undefined, router: { push: jest.fn() } }));

const originalAdapter = api.defaults.adapter;

function aProperty(overrides: Partial<Property> = {}): Property {
  return {
    id: "p1",
    name: "Elm House",
    address: "1 Elm St",
    classification: "investment",
    type: "long_term",
    is_active: true,
    activity_periods: [],
    created_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

interface Server {
  properties: Property[] | "fail" | "hold";
}

function startServer(properties: Server["properties"]): Server {
  const server: Server = { properties };
  const adapter: AxiosAdapter = async (config) => {
    if (server.properties === "hold") return new Promise(() => undefined);
    if (server.properties === "fail") return Promise.reject({ response: { status: 500, data: {} }, config, isAxiosError: true });
    return { data: server.properties, status: 200, statusText: "OK", headers: {}, config };
  };
  api.defaults.adapter = adapter;
  return server;
}

async function show() {
  await render(
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>
        <PropertiesScreen />
      </ToastProvider>
    </Provider>,
  );
}

beforeEach(() => {
  storedItems.clear();
  store.dispatch(baseApi.util.resetApiState());
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  jest.restoreAllMocks();
});

describe("PropertiesScreen info banner", () => {
  it("explains what properties are for, the website's words, before anything is dismissed", async () => {
    startServer([aProperty()]);
    await show();
    expect(await screen.findByText(PROPERTIES_INFO_MESSAGE)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Dismiss" })).toBeTruthy();
  });

  it("goes away on Dismiss, and stays away when the screen is opened again", async () => {
    startServer([aProperty()]);
    const first = await render(
      <Provider store={store}>
        <ToastProvider bottomOffset={0}>
          <PropertiesScreen />
        </ToastProvider>
      </Provider>,
    );
    await fireEvent.press(await screen.findByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText(PROPERTIES_INFO_MESSAGE)).toBeNull();
    expect(storedItems.get(PROPERTIES_INFO_DISMISSED_KEY)).toBe("true");
    await first.unmount();

    await show();
    await screen.findByText("Elm House");
    expect(screen.queryByText(PROPERTIES_INFO_MESSAGE)).toBeNull();
  });

  it("is not shown to someone who dismissed it before, even with no properties yet", async () => {
    storedItems.set(PROPERTIES_INFO_DISMISSED_KEY, "true");
    startServer([]);
    await show();
    await screen.findByText("You don't have any properties yet.");
    expect(screen.queryByText(PROPERTIES_INFO_MESSAGE)).toBeNull();
  });

  it("never flashes for someone who dismissed it: nothing shows until the phone has said so", async () => {
    let answer: (stored: string | null) => void = () => undefined;
    jest.spyOn(memorySecureStore, "getItemAsync").mockReturnValue(new Promise((resolve) => (answer = resolve)));
    startServer([aProperty()]);
    await show();
    await screen.findByText("Elm House");
    expect(screen.queryByText(PROPERTIES_INFO_MESSAGE)).toBeNull();
    await act(async () => answer("true"));
    expect(screen.queryByText(PROPERTIES_INFO_MESSAGE)).toBeNull();
  });

  it("is shown above the empty state, as the website shows it on an empty page", async () => {
    startServer([]);
    await show();
    await screen.findByText("You don't have any properties yet.");
    expect(screen.getByText(PROPERTIES_INFO_MESSAGE)).toBeTruthy();
  });
});

describe("PropertiesScreen", () => {
  it("shows a skeleton while the first answer is on its way", async () => {
    startServer("hold");
    await show();
    expect(await screen.findByTestId("properties-skeleton")).toBeTruthy();
  });

  it("shows a property's name, address and use, with no chips when it's in order", async () => {
    startServer([aProperty()]);
    await show();
    await screen.findByText("Elm House");
    expect(screen.getByText("1 Elm St")).toBeTruthy();
    expect(screen.getByText("Investment Property · Long-Term Rental")).toBeTruthy();
    expect(screen.queryByText("Inactive")).toBeNull();
    expect(screen.queryByText("Needs classification")).toBeNull();
    expect(screen.getByLabelText("Elm House, 1 Elm St, Investment Property · Long-Term Rental")).toBeTruthy();
  });

  it("marks one that's inactive, and leaves out a rental type it doesn't have", async () => {
    startServer([aProperty({ classification: "second_home", type: null, is_active: false, address: null })]);
    await show();
    await screen.findByText("Inactive");
    expect(screen.getByText("Second Home")).toBeTruthy();
  });

  it("counts what needs classifying and marks each row", async () => {
    startServer([aProperty({ classification: "unclassified", type: null }), aProperty({ id: "p2", name: "Oak Flat", classification: "unclassified", type: null })]);
    await show();
    await screen.findByText("2 properties need classifying.");
    expect(screen.getAllByText("Needs classification")).toHaveLength(2);
  });

  it("shows each activity period as a chip and reads them out", async () => {
    startServer([
      aProperty({
        activity_periods: [
          { id: 1, active_from: "2025-01-01", active_until: "2025-06-30" },
          { id: 2, active_from: "2025-09-01", active_until: "2025-12-31" },
        ],
      }),
    ]);
    await show();
    const first = activityPeriodText({ id: 1, active_from: "2025-01-01", active_until: "2025-06-30" });
    const second = activityPeriodText({ id: 2, active_from: "2025-09-01", active_until: "2025-12-31" });
    expect(await screen.findByText(first)).toBeTruthy();
    expect(screen.getByText(second)).toBeTruthy();
    expect(screen.getByLabelText(`Elm House, 1 Elm St, Investment Property · Long-Term Rental, ${first}, ${second}`)).toBeTruthy();
  });

  it("says one property, and reads out everything about a row with both chips", async () => {
    startServer([aProperty({ classification: "unclassified", type: null, is_active: false })]);
    await show();
    await screen.findByText("1 property needs classifying.");
    expect(screen.getByText("Inactive")).toBeTruthy();
    expect(screen.getByText("Needs classification")).toBeTruthy();
    expect(screen.getByLabelText("Elm House, 1 Elm St, Inactive, Needs classification")).toBeTruthy();
  });

  it("picks up changes when pulled down", async () => {
    const server = startServer([aProperty()]);
    await show();
    await screen.findByText("Elm House");
    server.properties = [aProperty({ name: "Elm Cottage" })];
    const refreshControl = screen.getByTestId("properties-list").props.refreshControl;
    await act(async () => {
      await refreshControl.props.onRefresh();
    });
    await screen.findByText("Elm Cottage");
  });

  it("offers a retry when the first load fails, and recovers", async () => {
    const server = startServer("fail");
    await show();
    await screen.findByText("I couldn't load your properties.");
    server.properties = [aProperty()];
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("Elm House");
  });

  it("keeps what it had and says so when a reload fails", async () => {
    const server = startServer([aProperty()]);
    await show();
    await screen.findByText("Elm House");
    server.properties = "fail";
    await act(async () => {
      await store.dispatch(propertiesApi.endpoints.getProperties.initiate(undefined, { forceRefetch: true }));
    });
    await screen.findByText(SHOWING_LAST_LOADED_MESSAGE);
    expect(screen.getByText("Elm House")).toBeTruthy();
  });
});
