import { PAYEE_RULE_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/payeeRuleMessages";
import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { ToastProvider } from "@platform/mobile";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Alert } from "react-native";
import { Provider } from "react-redux";
import VendorRuleDetailScreen from "../src/features/vendorRules/VendorRuleDetailScreen";
import { workspaceChosen } from "../src/features/workspace/workspaceSlice";
import { session } from "../src/lib/session";
import { store } from "../src/lib/store";
import { aRule, appliedTo, startClassificationRulesServer } from "../test-support/classificationRulesServer";
import { dismissAlert, pressAlertButton } from "../test-support/pressAlertButton";

jest.mock("expo-router", () => ({
  useIsFocused: () => false, useFocusEffect: () => undefined,
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const originalAdapter = api.defaults.adapter;
let alertSpy: jest.SpiedFunction<typeof Alert.alert>;
const APPLY_BUTTON = { name: MSG.applyToPast };

beforeEach(() => {
  session.tokenStore.set("token");
  store.dispatch(baseApi.util.resetApiState());
  store.dispatch(workspaceChosen("w1"));
  jest.clearAllMocks();
  alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  jest.restoreAllMocks();
});

async function showRule(options: Parameters<typeof startClassificationRulesServer>[0] = {}) {
  const server = startClassificationRulesServer({ rules: [aRule()], ...options });
  await render(
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>
        <VendorRuleDetailScreen id="r1" />
      </ToastProvider>
    </Provider>,
  );
  return server;
}

async function alertShown(): Promise<void> {
  await waitFor(() => expect(alertSpy).toHaveBeenCalled());
}

describe("applying a rule to past payments", () => {
  it("is for owners and admins only", async () => {
    await showRule({ role: "viewer" });
    await screen.findByText("Learned from your correction");
    expect(screen.queryByRole("button", APPLY_BUTTON)).toBeNull();
  });

  it("is not for a plain member either", async () => {
    await showRule({ role: "user" });
    await screen.findByText("Learned from your correction");
    expect(screen.queryByRole("button", APPLY_BUTTON)).toBeNull();
  });

  it("shows how many past payments it would refile, and files them on confirm", async () => {
    const server = await showRule();
    server.pastMatchCount = 3;
    await fireEvent.press(await screen.findByRole("button", APPLY_BUTTON));
    await alertShown();
    expect(alertSpy).toHaveBeenCalledWith(MSG.pastTitle, MSG.pastDescription(3, "home depot"), expect.any(Array), expect.anything());
    expect(appliedTo(server)).toEqual([]);
    await pressAlertButton(alertSpy, MSG.pastConfirm(3));
    expect(await screen.findByText(MSG.applied(3, "home depot"))).toBeTruthy();
    expect(appliedTo(server)).toEqual(["/classification-rules/r1/apply-to-past"]);
  });

  it("files nothing, and the button is free again, when the question is dismissed", async () => {
    const server = await showRule();
    server.pastMatchCount = 2;
    await fireEvent.press(await screen.findByRole("button", APPLY_BUTTON));
    await alertShown();
    await dismissAlert(alertSpy);
    expect(await screen.findByRole("button", APPLY_BUTTON)).toBeTruthy();
    expect(appliedTo(server)).toEqual([]);
  });

  it("files nothing when told not now", async () => {
    const server = await showRule();
    server.pastMatchCount = 2;
    await fireEvent.press(await screen.findByRole("button", APPLY_BUTTON));
    await alertShown();
    await pressAlertButton(alertSpy, MSG.pastSkip);
    expect(appliedTo(server)).toEqual([]);
  });

  it("says so when there is nothing to file, without asking", async () => {
    const server = await showRule();
    server.pastMatchCount = 0;
    await fireEvent.press(await screen.findByRole("button", APPLY_BUTTON));
    expect(await screen.findByText(MSG.nothingToApply("home depot"))).toBeTruthy();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it("says it couldn't count the past payments", async () => {
    const server = await showRule();
    server.failPastMatchesWith = 500;
    await fireEvent.press(await screen.findByRole("button", APPLY_BUTTON));
    expect(await screen.findByText(MSG.couldntCount)).toBeTruthy();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it("says it couldn't file them, and the button works again", async () => {
    const server = await showRule();
    server.pastMatchCount = 3;
    server.failApplyWith = 500;
    await fireEvent.press(await screen.findByRole("button", APPLY_BUTTON));
    await alertShown();
    await pressAlertButton(alertSpy, MSG.pastConfirm(3));
    expect(await screen.findByText(MSG.couldntApply)).toBeTruthy();
    expect(screen.getByRole("button", APPLY_BUTTON)).toBeTruthy();
  });
});

