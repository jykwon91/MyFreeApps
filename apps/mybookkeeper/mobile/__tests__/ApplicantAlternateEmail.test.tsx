import { APPLICANT_ALTERNATE_EMAIL_MESSAGES as ALTERNATE } from "@mybookkeeper/api-client/constants/applicantAlternateEmail";
import { APPLICANT_CONTACT_EMAIL_MESSAGES as EMAIL } from "@mybookkeeper/api-client/constants/applicantContactEmail";
import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { ToastProvider } from "@platform/mobile";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { AxiosAdapter, AxiosRequestConfig } from "axios";
import { Linking } from "react-native";
import { Provider } from "react-redux";
import ApplicantContact from "../src/features/applicants/ApplicantContact";
import { workspaceChosen } from "../src/features/workspace/workspaceSlice";
import { session } from "../src/lib/session";
import { store } from "../src/lib/store";

jest.mock("expo-router", () => ({
  useFocusEffect: () => undefined,
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  usePreventRemove: () => undefined,
}));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const originalAdapter = api.defaults.adapter;
const bodies: unknown[] = [];

function startServer(status = 200): void {
  const adapter: AxiosAdapter = async (config: AxiosRequestConfig) => {
    if (config.url === "/applicants/a1/alternate-contact-email") {
      bodies.push(JSON.parse(config.data as string));
      if (status >= 400) {
        return Promise.reject(
          Object.assign(new Error("HTTP"), { config, response: { data: { detail: "no" }, status, statusText: "", headers: {}, config } }),
        );
      }
    }
    return { data: {}, status: 200, statusText: "", headers: {}, config } as never;
  };
  api.defaults.adapter = adapter;
}

async function show(alternateEmail: string | null, canWrite = true): Promise<void> {
  await render(
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>
        <ApplicantContact
          alternateEmail={alternateEmail}
          applicantId="a1"
          canWrite={canWrite}
          email="sam@example.com"
          name="Sam Ortiz"
          phone={null}
        />
      </ToastProvider>
    </Provider>,
  );
}

async function typeAndSave(open: string, value: string): Promise<void> {
  await fireEvent.press(screen.getByRole("button", { name: open }));
  await fireEvent.changeText(screen.getByLabelText(ALTERNATE.label), value);
  await fireEvent.press(screen.getByRole("button", { name: ALTERNATE.save }));
}

beforeEach(async () => {
  bodies.length = 0;
  await session.tokenStore.set("token");
  store.dispatch(baseApi.util.resetApiState());
  store.dispatch(workspaceChosen("w1"));
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  jest.restoreAllMocks();
});

describe("a tenant's alternate email", () => {
  it("adds one with the email keyboard and offers to write to either address", async () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    startServer();
    await show(null);
    await fireEvent.press(screen.getByRole("button", { name: ALTERNATE.add }));
    expect(screen.getByLabelText(ALTERNATE.label).props).toMatchObject({ keyboardType: "email-address" });

    await fireEvent.changeText(screen.getByLabelText(ALTERNATE.label), " sam.work@example.org ");
    await fireEvent.press(screen.getByRole("button", { name: ALTERNATE.save }));

    expect(await screen.findByText(ALTERNATE.saved)).toBeTruthy();
    expect(bodies).toEqual([{ alternate_contact_email: "sam.work@example.org" }]);
    expect(screen.getByRole("button", { name: ALTERNATE.change })).toBeTruthy();
    expect(screen.getByRole("button", { name: EMAIL.change })).toBeTruthy();
    expect(screen.getByText("Email sam@example.com")).toBeTruthy();
    expect(screen.getByText("Email sam.work@example.org (alternate)")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Email Sam Ortiz at their alternate address, sam.work@example.org"));
    expect(open).toHaveBeenCalledWith("mailto:sam.work%40example.org");
  });

  it("removes it when the field is cleared", async () => {
    startServer();
    await show("old@example.org");
    await typeAndSave(ALTERNATE.change, "");

    expect(await screen.findByText(ALTERNATE.removed)).toBeTruthy();
    expect(bodies).toEqual([{ alternate_contact_email: null }]);
    expect(screen.queryByText(/\(alternate\)/)).toBeNull();
  });

  it.each([
    [422, ALTERNATE.invalid],
    [409, ALTERNATE.duplicate],
  ])("keeps the field open and says why the server refused it (%i)", async (status, words) => {
    startServer(status);
    await show(null);
    await typeAndSave(ALTERNATE.add, "sam@example.com");

    await waitFor(() => expect(screen.getByText(words)).toBeTruthy());
    expect(screen.getByLabelText(`${ALTERNATE.label}, error: ${words}`).props.value).toBe("sam@example.com");
  });

  it("has no edit button for a viewer", async () => {
    startServer();
    await show("old@example.org", false);
    expect(screen.queryByRole("button", { name: ALTERNATE.change })).toBeNull();
    expect(screen.getByText("Email old@example.org (alternate)")).toBeTruthy();
  });
});
