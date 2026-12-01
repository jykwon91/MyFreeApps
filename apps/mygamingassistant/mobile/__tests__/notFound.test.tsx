import { screen } from "@testing-library/react-native";
import { NOT_FOUND_BODY, NOT_FOUND_HEADING, NOT_FOUND_HOME_LABEL } from "../src/constants/notFound";
import { renderApp } from "../test-support/renderApp";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);

describe("not-found screen", () => {
  it("shows the copy for an unknown address", async () => {
    await renderApp("/no-such-page");

    expect(await screen.findByText(NOT_FOUND_HEADING)).toBeTruthy();
    expect(screen.getByText(NOT_FOUND_BODY)).toBeTruthy();
    expect(screen.getByText(NOT_FOUND_HOME_LABEL)).toBeTruthy();
  });
});
