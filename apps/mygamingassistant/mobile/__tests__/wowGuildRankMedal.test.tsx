import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { GUILD_HOME_ICON_SIZES, GUILD_MEDAL_MAX_FONT_SCALE } from "../src/constants/wowGuildHome";
import GuildRankMedal from "../src/features/wow/guild/home/GuildRankMedal";

describe("a rank medal", () => {
  it("is at least a circle, and grows rather than fixing its width, so a 4-digit rank and large text stay inside it", async () => {
    await render(<GuildRankMedal rank={1234} tied={false} />);
    const medal = screen.getByLabelText("1234th place");
    const style = StyleSheet.flatten(medal.props.style);
    expect(style.minWidth).toBe(GUILD_HOME_ICON_SIZES.medal);
    expect(style.minHeight).toBe(GUILD_HOME_ICON_SIZES.medal);
    expect(style.width).toBeUndefined();
    expect(style.height).toBeUndefined();
    expect(style.paddingHorizontal).toBeGreaterThan(0);
    const number = screen.getByText("1234");
    expect(number.props.maxFontSizeMultiplier).toBe(GUILD_MEDAL_MAX_FONT_SCALE);
    expect(number.props.numberOfLines).toBe(1);
  });

  it("says a tied place aloud", async () => {
    await render(<GuildRankMedal rank={2} tied />);
    expect(screen.getByLabelText("2nd place (tied)")).toBeTruthy();
  });
});
