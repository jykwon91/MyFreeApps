import { WOW_ICON_BUILD } from "@mygamingassistant/api-client/wow/data/icons/wowIconConfig";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { API_BASE_URL } from "../src/constants/api";
import GameIcon from "../src/features/wow/shared/GameIcon";

const ICON = { fileDataId: 134829, quality: null };
const HIDDEN = { includeHiddenElements: true };

describe("a game icon", () => {
  it("comes from the app's API, and is hidden from a screen reader beside its name", async () => {
    await render(<GameIcon icon={ICON} size={32} />);
    expect(screen.getByTestId("game-icon", HIDDEN).props.source).toEqual({ uri: `${API_BASE_URL}/wow/icons/${WOW_ICON_BUILD}/134829.webp` });
    expect(screen.queryByRole("image")).toBeNull();
  });

  it("keeps its box, and its name, when the picture fails", async () => {
    await render(<GameIcon icon={ICON} label="Mage" size={48} />);
    await fireEvent(screen.getByTestId("game-icon", HIDDEN), "error");
    expect(screen.queryByTestId("game-icon", HIDDEN)).toBeNull();
    expect(screen.getByRole("image", { name: "Mage" }).props.style).toMatchObject({ width: 48, height: 48 });
  });

  it("is an empty box when there is no icon", async () => {
    await render(<GameIcon icon={null} label="Nothing" size={24} />);
    expect(screen.queryByTestId("game-icon", HIDDEN)).toBeNull();
    expect(screen.getByRole("image", { name: "Nothing" })).toBeTruthy();
  });
});
