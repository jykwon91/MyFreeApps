import { SUPPORT_MESSAGES, TRANSPARENCY_MESSAGES } from "@platform/core/constants/support";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Linking } from "react-native";
import SupportScreen from "../components/SupportScreen";
import ToastProvider from "../components/ToastProvider";

const FIGURES = { month: "June 2026", costs_cents: 8200, donations_cents: 4700, updated_at: null, configured: true };

function answerFigures(body: unknown, ok = true): jest.Mock {
  const fetchMock = jest.fn().mockResolvedValue({ ok, status: ok ? 200 : 500, json: async () => body });
  global.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

async function renderScreen(props: Partial<React.ComponentProps<typeof SupportScreen>> = {}) {
  await render(
    <ToastProvider bottomOffset={0}>
      <SupportScreen apiBaseUrl="https://api.test/api" {...props} />
    </ToastProvider>,
  );
}

describe("SupportScreen", () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it("shows the heading, a video note and a disabled donate button when nothing is set up yet", async () => {
    answerFigures({ ...FIGURES, configured: false });
    await renderScreen();
    expect(screen.getByRole("header", { name: SUPPORT_MESSAGES.heading })).toBeTruthy();
    expect(screen.getByText(SUPPORT_MESSAGES.videoComingSoon)).toBeTruthy();
    expect(screen.getByRole("button", { name: SUPPORT_MESSAGES.donateLabel }).props.accessibilityState.disabled).toBe(true);
    expect(screen.getByText(SUPPORT_MESSAGES.donateComingSoon)).toBeTruthy();
  });

  it("opens Ko-fi outside the app", async () => {
    answerFigures({ ...FIGURES, configured: false });
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await renderScreen({ kofiUrl: "https://ko-fi.com/test" });
    await fireEvent.press(screen.getByRole("button", { name: SUPPORT_MESSAGES.donateLabel }));
    expect(open).toHaveBeenCalledWith("https://ko-fi.com/test");
    expect(screen.getByText(SUPPORT_MESSAGES.donateNote)).toBeTruthy();
  });

  it("plays the video on YouTube", async () => {
    answerFigures({ ...FIGURES, configured: false });
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await renderScreen({ youtubeVideoId: "xyz" });
    await fireEvent.press(screen.getByRole("button", { name: SUPPORT_MESSAGES.videoTitle }));
    expect(open).toHaveBeenCalledWith("https://www.youtube.com/watch?v=xyz");
  });

  it("shows this month's costs against donations", async () => {
    const fetchMock = answerFigures(FIGURES);
    await renderScreen();
    expect(await screen.findByText(TRANSPARENCY_MESSAGES.runningCosts("June 2026"))).toBeTruthy();
    expect(screen.getByText("$47.00")).toBeTruthy();
    expect(screen.getByText("$82.00")).toBeTruthy();
    // The bar speaks the status line as its value, so the printed copy is hidden from a screen reader.
    const bar = screen.getByRole("progressbar");
    expect(bar.props.accessibilityValue.text).toBe("57% of this month's costs covered.");
    expect(screen.getByText("57% of this month's costs covered.", { includeHiddenElements: true }).props.importantForAccessibility).toBe("no");
    expect(fetchMock).toHaveBeenCalledWith("https://api.test/api/transparency", expect.objectContaining({ credentials: "omit" }));
  });

  it("says when the goal is met", async () => {
    answerFigures({ ...FIGURES, donations_cents: 9000 });
    await renderScreen();
    expect(await screen.findByText(TRANSPARENCY_MESSAGES.goalMet)).toBeTruthy();
  });

  it("shows a card the size of the loaded one while the figures load", async () => {
    global.fetch = jest.fn(() => new Promise(() => undefined)) as unknown as typeof fetch;
    await renderScreen();
    expect(screen.getByRole("progressbar", { busy: true })).toBeTruthy();
  });

  it("says so when the figures can't be read, and asks again on Try again", async () => {
    const fetchMock = answerFigures({}, false);
    await renderScreen();
    expect(await screen.findByText(TRANSPARENCY_MESSAGES.unavailable)).toBeTruthy();

    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => FIGURES });
    await fireEvent.press(screen.getByRole("button", { name: TRANSPARENCY_MESSAGES.retry }));
    expect(await screen.findByText(TRANSPARENCY_MESSAGES.runningCosts("June 2026"))).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("leaves the figures out for an app that can't read them", async () => {
    const fetchMock = answerFigures(FIGURES);
    await renderScreen({ showTransparency: false });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByText(TRANSPARENCY_MESSAGES.unavailable)).toBeNull();
  });
});
