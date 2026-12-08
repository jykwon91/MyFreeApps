/** The item quality and tone colours are text: each must be readable on every surface it can sit on. */
import { ITEM_QUALITIES } from "@mygamingassistant/api-client/wow/data/itemSlots";
import { TONE_NAME } from "@mygamingassistant/api-client/wow/types/shared/toneName";
import { darkColors, lightColors } from "@platform/mobile";
import { processColor } from "react-native";
import { darkQualityColors, lightQualityColors } from "../src/constants/wowQualityColors";
import { darkTreeArrowColors, darkTreeCellColors, lightTreeArrowColors, lightTreeCellColors } from "../src/constants/wowTreeCellStyles";
import { darkWowToneColors, lightWowToneColors } from "../src/constants/wowToneColors";
import { CHARACTER_RENDER_BACKGROUND, CHARACTER_RENDER_FOREGROUND } from "../src/constants/wowCharacter";

const AA_TEXT = 4.5;
const AA_GRAPHIC = 3;

function luminance(color: string): number {
  const argb = processColor(color);
  if (typeof argb !== "number") throw new Error(`Not a color: ${color}`);
  const [red, green, blue] = [16, 8, 0].map((shift) => {
    const channel = ((argb >>> shift) & 0xff) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(first: string, second: string): number {
  const [lighter, darker] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

describe.each([
  ["light", lightColors, lightQualityColors, lightWowToneColors, lightTreeCellColors, lightTreeArrowColors],
  ["dark", darkColors, darkQualityColors, darkWowToneColors, darkTreeCellColors, darkTreeArrowColors],
])("in the %s theme", (_theme, colors, qualities, tones, cells, arrows) => {
  const surfaces = [colors.background, colors.card, colors.muted];

  it.each(ITEM_QUALITIES)("a %s item's name is readable", (quality) => {
    expect(Math.min(...surfaces.map((surface) => contrast(qualities[quality], surface)))).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it.each(["maxed", "partial", "open", "locked"] as const)("a %s spend cell's border is seen and its rank counter read on the card", (state) => {
    expect(contrast(cells[state].border, colors.card)).toBeGreaterThanOrEqual(AA_GRAPHIC);
    expect(contrast(cells[state].counter, colors.card)).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it.each(["met", "unmet"] as const)("a %s prerequisite arrow is seen on the card", (kind) => {
    expect(contrast(arrows[kind], colors.card)).toBeGreaterThanOrEqual(AA_GRAPHIC);
  });

  it.each(Object.values(TONE_NAME))("%s text is readable", (tone) => {
    expect(Math.min(...surfaces.map((surface) => contrast(tones[tone], surface)))).toBeGreaterThanOrEqual(AA_TEXT);
  });
});

it("the picture's words are readable on its backdrop", () => {
  expect(contrast(CHARACTER_RENDER_FOREGROUND, CHARACTER_RENDER_BACKGROUND)).toBeGreaterThanOrEqual(AA_TEXT);
});
