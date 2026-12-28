import { APPLICANT_CONTACT_PHONE_MESSAGES as PHONE } from "@mybookkeeper/api-client/constants/applicantContactPhone";
import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { ToastProvider } from "@platform/mobile";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { AxiosAdapter, AxiosRequestConfig } from "axios";
import { Provider } from "react-redux";
import ApplicantContact from "../src/features/applicants/ApplicantContact";
import { workspaceChosen } from "../src/features/workspace/workspaceSlice";
import { session } from "../src/lib/session";
import { store } from "../src/lib/store";

jest.mock("expo-router", () => ({
  useIsFocused: () => false, useFocusEffect: () => undefined,
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  usePreventRemove: () => undefined,
}));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const originalAdapter = api.defaults.adapter;
const bodies: unknown[] = [];

function startServer(status = 200): void {
  const adapter: AxiosAdapter = async (config: AxiosRequestConfig) => {
    if (config.url === "/applicants/a1/contact-phone") {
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

async function show(phone: string | null, canWrite = true): Promise<void> {
  await render(
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>
        <ApplicantContact applicantId="a1" canWrite={canWrite} email={null} name="Sam Ortiz" phone={phone} />
      </ToastProvider>
    </Provider>,
  );
}

beforeEach(async () => {
  bodies.length = 0;
  await session.tokenStore.set("token");
  store.dispatch(baseApi.util.resetApiState());
  store.dispatch(workspaceChosen("w1"));
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
});

describe("a tenant's phone number", () => {
  it("adds one with the phone keyboard and says so", async () => {
    startServer();
    await show(null);
    await fireEvent.press(screen.getByRole("button", { name: PHONE.add }));
    expect(screen.getByLabelText(PHONE.label).props).toMatchObject({ keyboardType: "phone-pad", autoComplete: "off" });

    await fireEvent.changeText(screen.getByLabelText(PHONE.label), " (713) 555-0100 ");
    await fireEvent.press(screen.getByRole("button", { name: PHONE.save }));

    expect(await screen.findByText(PHONE.saved)).toBeTruthy();
    expect(bodies).toEqual([{ contact_phone: "(713) 555-0100" }]);
    expect(screen.getByRole("button", { name: PHONE.change })).toBeTruthy();
  });

  it("removes it when the field is cleared", async () => {
    startServer();
    await show("+17135550100");
    await fireEvent.press(screen.getByRole("button", { name: PHONE.change }));
    await fireEvent.changeText(screen.getByLabelText(PHONE.label), "");
    await fireEvent.press(screen.getByRole("button", { name: PHONE.save }));

    expect(await screen.findByText(PHONE.removed)).toBeTruthy();
    expect(bodies).toEqual([{ contact_phone: null }]);
    expect(screen.getByRole("button", { name: PHONE.add })).toBeTruthy();
  });

  it("keeps the field open with a message when the server says it isn't a number", async () => {
    startServer(422);
    await show(null);
    await fireEvent.press(screen.getByRole("button", { name: PHONE.add }));
    await fireEvent.changeText(screen.getByLabelText(PHONE.label), "abc");
    await fireEvent.press(screen.getByRole("button", { name: PHONE.save }));

    await waitFor(() => expect(screen.getByText(PHONE.invalid)).toBeTruthy());
    expect(screen.getByLabelText(`${PHONE.label}, error: ${PHONE.invalid}`).props.value).toBe("abc");
  });

  it("has no edit button for a viewer", async () => {
    startServer();
    await show("+17135550100", false);
    expect(screen.queryByRole("button", { name: PHONE.change })).toBeNull();
  });
});
