import { AI_REFUSAL_MESSAGES } from "@myjobhunter/api-client/constants/aiRefusalMessages";
import { baseApi } from "@platform/core/store/baseApi";
import { render, screen, within } from "@testing-library/react-native";
import { COMPANY_RESEARCH_MESSAGES as MESSAGES } from "../src/constants/companyResearch";
import ResearchFailed from "../src/features/companyDetail/ResearchFailed";
import { store } from "../src/lib/store";
import { companyDetailRoutes } from "../test-support/companyDetailRoutes";
import { companyRecord } from "../test-support/companyRecord";
import { renderCompanyDetail } from "../test-support/renderCompanyDetail";
import { researchRecord } from "../test-support/researchRecord";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { storedItems } from "@platform/mobile/test-support/memorySecureStore";
import { storeSession } from "@platform/mobile/test-support/storedSession";
import type { FakeReply } from "@platform/mobile/test-support/types/FakeReply";

jest.mock("expo-secure-store", () => jest.requireActual("@platform/mobile/test-support/memorySecureStore"));
jest.mock("expo-application", () => jest.requireActual("@platform/mobile/test-support/fakeApplication"));
jest.mock("expo-device", () => ({ deviceName: "Test Phone", modelName: "iPhone" }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-router", () => jest.requireActual("../test-support/mockExpoRouter").mockExpoRouter);

const ID = "c-test";
const COMPANY = companyRecord({ id: ID, name: "Test Company 1" });
const NOTICE = AI_REFUSAL_MESSAGES.ai_not_enabled;
const NOT_ENABLED = { "GET /users/me": (): FakeReply => ({ status: 200, data: { id: "u1", email: "test.person1@example.com", ai_enabled: false } }) };
const research = () => within(screen.getByTestId("company-research"));

beforeEach(() => {
  storedItems.clear();
  storeSession();
  store.dispatch(baseApi.util.resetApiState());
});

describe("company research for a user outside private testing", () => {
  it("replaces Run research with the notice when there is none", async () => {
    serve({ ...companyDetailRoutes(COMPANY), ...NOT_ENABLED, [`GET /companies/${ID}/research`]: () => ({ status: 404, data: { detail: "No research" } }) });
    await renderCompanyDetail(ID);

    expect(await research().findByText(MESSAGES.noneBody)).toBeTruthy();
    expect(await research().findByText(NOTICE)).toBeTruthy();
    expect(research().queryByRole("button", { name: MESSAGES.run })).toBeNull();
  });

  it("keeps the research it has but replaces Re-run with the notice", async () => {
    serve({
      ...companyDetailRoutes(COMPANY),
      ...NOT_ENABLED,
      [`GET /companies/${ID}/research`]: () => ({ status: 200, data: researchRecord({ company_id: ID, overall_sentiment: "positive", last_researched_at: "2026-10-20T12:00:00Z" }) }),
    });
    await renderCompanyDetail(ID);

    expect(await research().findByText("Positive")).toBeTruthy();
    expect(await research().findByText(NOTICE)).toBeTruthy();
    expect(research().queryByRole("button", { name: MESSAGES.rerun })).toBeNull();
  });
});

describe("a failed run for a user outside private testing", () => {
  it("offers the notice instead of Try again, and Try again when it is enabled", async () => {
    const onRun = jest.fn();
    await render(<ResearchFailed canRun={false} failure={{ reason: "retryable", detail: null }} isRunning={false} onRun={onRun} />);
    expect(screen.getByText(NOTICE)).toBeTruthy();
    expect(screen.queryByRole("button", { name: MESSAGES.tryAgain })).toBeNull();
  });

  it("keeps Try again for a user who can run research", async () => {
    await render(<ResearchFailed canRun failure={{ reason: "retryable", detail: null }} isRunning={false} onRun={jest.fn()} />);
    expect(screen.getByRole("button", { name: MESSAGES.tryAgain })).toBeTruthy();
    expect(screen.queryByText(NOTICE)).toBeNull();
  });
});
