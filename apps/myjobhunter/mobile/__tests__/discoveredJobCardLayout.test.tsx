/**
 * The card's button rows on a narrow screen or with large text. Jest can't lay anything out, so this
 * holds the style that keeps a label whole: a row wraps, and a button is never narrower than its label.
 */
import { render, screen } from "@testing-library/react-native";
import { ToastProvider } from "@platform/mobile";
import { StyleSheet } from "react-native";
import { Provider } from "react-redux";
import DiscoveredJobCard from "../src/features/discover/DiscoveredJobCard";
import { store } from "../src/lib/store";
import { discoveredJobRecord } from "../test-support/discoveredJobRecord";

jest.mock("expo-secure-store", () => jest.requireActual("@platform/mobile/test-support/memorySecureStore"));
jest.mock("expo-application", () => jest.requireActual("@platform/mobile/test-support/fakeApplication"));
jest.mock("expo-device", () => ({ deviceName: "Test Phone", modelName: "iPhone" }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

it("wraps its button rows instead of squeezing the labels", async () => {
  await render(
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>
        <DiscoveredJobCard
          isScoringInFlight={false}
          job={discoveredJobRecord({ id: "job-1", source_url: "https://example.com/job" })}
          onShowPeople={() => undefined}
          profileUpdatedAt={null}
          sources={[]}
        />
      </ToastProvider>
    </Provider>,
  );

  for (const row of ["discovered-job-triage", "discovered-job-links"]) {
    expect(StyleSheet.flatten(screen.getByTestId(row).props.style)).toMatchObject({ flexDirection: "row", flexWrap: "wrap" });
  }
  for (const name of [/^Apply /, /^Save /, /^Open /, /^People /, /^Dismiss /]) {
    const style = StyleSheet.flatten(screen.getByRole("button", { name }).props.style);
    expect(style.flexGrow).toBe(1);
    // `flex: 1` shares the row equally, however long the label is.
    expect(style.flex).toBeUndefined();
    expect(style.flexBasis).toBeUndefined();
    expect(style.minHeight).toBeGreaterThanOrEqual(44);
  }
});
