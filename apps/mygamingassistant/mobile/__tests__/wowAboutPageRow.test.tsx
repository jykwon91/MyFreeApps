import { PROVENANCE_LABEL } from "@mygamingassistant/api-client/wow/data/provenance/provenanceLabels";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { fireEvent, render, screen } from "@testing-library/react-native";
import AboutPageRow from "../src/features/wow/shared/AboutPageRow";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);

describe("the About row's note", () => {
  it("puts a space between the words and the source tag that follows them", async () => {
    await render(<AboutPageRow paragraphs={[["Read from the game files", { provenance: PROVENANCE.client }, ". Then more words."]]} title="Where this comes from" />);
    await fireEvent.press(screen.getByRole("button", { name: "Where this comes from" }));
    expect(await screen.findByText(`Read from the game files (${PROVENANCE_LABEL.client}). Then more words.`)).toBeTruthy();
  });
});
