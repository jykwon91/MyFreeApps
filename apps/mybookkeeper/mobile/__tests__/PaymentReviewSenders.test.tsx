import { PERSONAL_TRANSFER_LABELS as L } from "@mybookkeeper/api-client/constants/personalTransferLabels";
import type { PersonalTransferSender } from "@mybookkeeper/api-client/types/personal-transfer/personal-transfer-sender";
import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { ToastProvider } from "@platform/mobile";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { AxiosAdapter, AxiosRequestConfig } from "axios";
import type { ReactNode } from "react";
import { Alert } from "react-native";
import { Provider } from "react-redux";
import { PERSONAL_TRANSFER_SENDER_MESSAGES as MESSAGES } from "../src/constants/personalTransferSenders";
import { PAYMENT_REVIEW_MESSAGES } from "../src/constants/paymentReview";
import PaymentReviewScreen from "../src/features/paymentReview/PaymentReviewScreen";
import { useCanWrite } from "../src/features/workspace/useCanWrite";
import { store } from "../src/lib/store";
import { pressAlertButton } from "../test-support/pressAlertButton";

jest.mock("expo-router", () => ({ useFocusEffect: () => undefined, router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
jest.mock("../src/features/workspace/useCanWrite", () => ({ useCanWrite: jest.fn() }));

const SENDERS_URL = "/personal-transfer-senders";
const originalAdapter = api.defaults.adapter;
let alertSpy: jest.SpiedFunction<typeof Alert.alert>;

function aSender(id: string, name: string, handle = ""): PersonalTransferSender {
  return { id, display_name: name, payer_handle: handle };
}

interface Server {
  senders: PersonalTransferSender[];
  sendersStatus: number;
  forgetStatus: number;
  forgetDetail?: unknown;
  deletes: string[];
  sendersReads: number;
  releaseForget?: () => void;
  holdForget: boolean;
}

function serve(senders: PersonalTransferSender[]): Server {
  const server: Server = { senders, sendersStatus: 200, forgetStatus: 204, deletes: [], sendersReads: 0, holdForget: false };
  const adapter: AxiosAdapter = async (config: AxiosRequestConfig & { url?: string }) => {
    const url = config.url ?? "";
    const respond = (status: number, data: unknown) => {
      const response = { data, status, statusText: "", headers: {}, config } as never;
      if (status >= 400) throw Object.assign(new Error("refused"), { isAxiosError: true, response, config });
      return response;
    };
    if (url === "/transactions/attribution-review-queue") return respond(200, { items: [], total: 0, pending_count: 0 });
    if (url === SENDERS_URL) {
      server.sendersReads += 1;
      return respond(server.sendersStatus, server.sendersStatus === 200 ? server.senders : {});
    }
    if (url.startsWith(`${SENDERS_URL}/`) && config.method === "delete") {
      const id = url.split("/")[2];
      server.deletes.push(id);
      if (server.holdForget) await new Promise<void>((resolve) => (server.releaseForget = resolve));
      if (server.forgetStatus >= 400) return respond(server.forgetStatus, { detail: "secret server words" });
      server.senders = server.senders.filter((sender) => sender.id !== id);
      return respond(204, null);
    }
    return respond(200, {});
  };
  api.defaults.adapter = adapter;
  return server;
}

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>{children}</ToastProvider>
    </Provider>
  );
}

async function showScreen() {
  await render(<PaymentReviewScreen />, { wrapper: Wrapper });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

beforeEach(() => {
  store.dispatch(baseApi.util.resetApiState());
  jest.mocked(useCanWrite).mockReturnValue(true);
  alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
});

afterAll(() => {
  api.defaults.adapter = originalAdapter;
});

describe("Senders I skip on Payment Review", () => {
  it("lists the remembered senders, with their handle when there is one", async () => {
    serve([aSender("s1", "Dao Nguyen", "dao@example.com"), aSender("s2", "Mai Tran")]);
    await showScreen();
    expect(await screen.findByText("Dao Nguyen")).toBeTruthy();
    expect(screen.getByText("dao@example.com")).toBeTruthy();
    expect(screen.getByText("Mai Tran")).toBeTruthy();
    expect(screen.getByText(L.sendersHeading)).toBeTruthy();
    expect(screen.getAllByTestId("personal-transfer-sender")).toHaveLength(2);
  });

  it("shows a skeleton while the senders load", async () => {
    serve([aSender("s1", "Dao Nguyen")]);
    await render(<PaymentReviewScreen />, { wrapper: Wrapper });
    expect(screen.getByTestId("personal-transfer-senders-skeleton")).toBeTruthy();
    expect(await screen.findByText("Dao Nguyen")).toBeTruthy();
    expect(screen.queryByTestId("personal-transfer-senders-skeleton")).toBeNull();
  });

  it("says so when nobody is remembered yet", async () => {
    serve([]);
    await showScreen();
    expect(await screen.findByText(L.sendersEmpty)).toBeTruthy();
  });

  it("explains a load failure and tries again", async () => {
    const server = serve([aSender("s1", "Dao Nguyen")]);
    server.sendersStatus = 500;
    await showScreen();
    expect(await screen.findByText(L.sendersLoadError)).toBeTruthy();
    server.sendersStatus = 200;
    await act(async () => {
      fireEvent.press(screen.getByText(MESSAGES.tryAgain));
    });
    expect(await screen.findByText("Dao Nguyen")).toBeTruthy();
  });

  it("collapses a long list and shows all on request", async () => {
    serve(Array.from({ length: 12 }, (_, index) => aSender(`s${index}`, `Sender ${index}`)));
    await showScreen();
    expect(await screen.findAllByTestId("personal-transfer-sender")).toHaveLength(10);
    await act(async () => {
      fireEvent.press(screen.getByText(L.sendersShowAll(12)));
    });
    expect(screen.getAllByTestId("personal-transfer-sender")).toHaveLength(12);
  });

  it("asks first, then forgets the sender, drops the row and says so", async () => {
    const server = serve([aSender("s1", "Dao Nguyen"), aSender("s2", "Mai Tran")]);
    await showScreen();
    await act(async () => {
      fireEvent.press(await screen.findByLabelText(L.forgetAria("Dao Nguyen")));
    });
    expect(alertSpy).toHaveBeenCalledWith(L.forgetConfirmTitle("Dao Nguyen"), L.forgetConfirmBody("Dao Nguyen"), expect.anything(), expect.anything());
    expect(server.deletes).toEqual([]);

    await pressAlertButton(alertSpy, L.forget);
    expect(await screen.findByText("I'll stop skipping Dao Nguyen. Their next payment will show up in Payment Review.")).toBeTruthy();
    expect(server.deletes).toEqual(["s1"]);
    await waitFor(() => expect(screen.queryByText("Dao Nguyen")).toBeNull());
    expect(screen.getByText("Mai Tran")).toBeTruthy();
  });

  it("sends nothing when the question is cancelled", async () => {
    const server = serve([aSender("s1", "Dao Nguyen")]);
    await showScreen();
    await act(async () => {
      fireEvent.press(await screen.findByLabelText(L.forgetAria("Dao Nguyen")));
    });
    await pressAlertButton(alertSpy, "Cancel");
    expect(server.deletes).toEqual([]);
    expect(screen.getByText("Dao Nguyen")).toBeTruthy();
  });

  it("shows the removing state on that row only, and disables the others", async () => {
    const server = serve([aSender("s1", "Dao Nguyen"), aSender("s2", "Mai Tran")]);
    server.holdForget = true;
    await showScreen();
    await act(async () => {
      fireEvent.press(await screen.findByLabelText(L.forgetAria("Dao Nguyen")));
    });
    await pressAlertButton(alertSpy, L.forget);
    expect(await screen.findByText(MESSAGES.removing)).toBeTruthy();
    expect(screen.getAllByText(MESSAGES.removing)).toHaveLength(1);
    expect(screen.getByLabelText(L.forgetAria("Mai Tran"))).toBeDisabled();
    await act(async () => {
      server.releaseForget?.();
    });
    await waitFor(() => expect(screen.queryByText(MESSAGES.removing)).toBeNull());
  });

  it("keeps the row and tells the person when forgetting fails, never showing the server's words", async () => {
    const server = serve([aSender("s1", "Dao Nguyen")]);
    server.forgetStatus = 500;
    await showScreen();
    await act(async () => {
      fireEvent.press(await screen.findByLabelText(L.forgetAria("Dao Nguyen")));
    });
    await pressAlertButton(alertSpy, L.forget);
    expect(await screen.findByText(/I'm not sure|couldn't stop skipping/)).toBeTruthy();
    expect(screen.queryByText(/secret server words/)).toBeNull();
    expect(screen.getByText("Dao Nguyen")).toBeTruthy();
  });

  it("says the sender couldn't be forgotten when the server refuses the request", async () => {
    const server = serve([aSender("s1", "Dao Nguyen")]);
    server.forgetStatus = 422;
    await showScreen();
    await act(async () => {
      fireEvent.press(await screen.findByLabelText(L.forgetAria("Dao Nguyen")));
    });
    await pressAlertButton(alertSpy, L.forget);
    expect(await screen.findByText(L.forgetFailed)).toBeTruthy();
  });

  it("lists the senders but offers no way to forget them to a viewer", async () => {
    jest.mocked(useCanWrite).mockReturnValue(false);
    serve([aSender("s1", "Dao Nguyen")]);
    await showScreen();
    expect(await screen.findByText("Dao Nguyen")).toBeTruthy();
    expect(screen.queryByLabelText(L.forgetAria("Dao Nguyen"))).toBeNull();
    expect(screen.queryByText(L.forget)).toBeNull();
  });

  it("still shows the senders when the queue is empty", async () => {
    serve([aSender("s1", "Dao Nguyen")]);
    await showScreen();
    expect(await screen.findByText(PAYMENT_REVIEW_MESSAGES.noneHeading)).toBeTruthy();
    expect(await screen.findByText("Dao Nguyen")).toBeTruthy();
  });
});
