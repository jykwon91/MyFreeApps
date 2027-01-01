import { EMPTY_UTILITY_PLAN_FORM } from "@mybookkeeper/api-client/utils/utilityPlanForm";
import { render, screen } from "@testing-library/react-native";
import { UTILITY_PLAN_ACCOUNT_MAX_LENGTH, UTILITY_PLAN_TEXT_MAX_LENGTH } from "../src/constants/utilityPlanForm";
import UtilityPlanFormFields from "../src/features/utilityPlans/UtilityPlanFormFields";

jest.mock("@react-native-community/datetimepicker", () => {
  const { View } = jest.requireActual("react-native");
  return { __esModule: true, default: View, DateTimePickerAndroid: { open: jest.fn() } };
});

const HIDDEN = { includeHiddenElements: true };

async function show(values = EMPTY_UTILITY_PLAN_FORM) {
  await render(<UtilityPlanFormFields isBusy={false} onChange={jest.fn()} onPickService={jest.fn()} problems={{}} values={values} />);
}

describe("the utility plan form's text limits", () => {
  it("shows how much of each limit is used before anything is typed", async () => {
    await show();
    expect(screen.getAllByText(`0 / ${UTILITY_PLAN_TEXT_MAX_LENGTH}`, HIDDEN)).toHaveLength(2);
    expect(screen.getAllByText(`0 / ${UTILITY_PLAN_ACCOUNT_MAX_LENGTH}`, HIDDEN)).toHaveLength(1);
  });

  it("counts what is typed", async () => {
    await show({ ...EMPTY_UTILITY_PLAN_FORM, providerName: "Reliant", accountNumber: "12345" });
    expect(screen.getByText(`7 / ${UTILITY_PLAN_TEXT_MAX_LENGTH}`, HIDDEN)).toBeTruthy();
    expect(screen.getByText(`5 / ${UTILITY_PLAN_ACCOUNT_MAX_LENGTH}`, HIDDEN)).toBeTruthy();
  });

  it("shows a counter only on the three fields that have a limit", async () => {
    await show();
    expect(screen.queryAllByTestId("character-counter", HIDDEN)).toHaveLength(3);
  });
});
