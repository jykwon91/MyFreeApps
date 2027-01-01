/** The item quality and tone colours are text: each must be readable on every surface it can sit on. */
import { CLASS_COLORS } from "@mygamingassistant/api-client/wow/data/guild/classColors";
import { GUILD_BANNER_FALLBACK, GUILD_BANNER_STYLES } from "@mygamingassistant/api-client/wow/data/guild/guildBannerConfig";
import { GUILD_TITLE_TIER_STYLES } from "@mygamingassistant/api-client/wow/data/guild/titleTiers";
import { ITEM_QUALITIES } from "@mygamingassistant/api-client/wow/data/itemSlots";
import { TONE_NAME } from "@mygamingassistant/api-client/wow/types/shared/toneName";
import { darkColors, lightColors } from "@platform/mobile";
import { processColor } from "react-native";
import { darkQualityColors, lightQualityColors } from "../src/constants/wowQualityColors";
import { darkTreeArrowColors, darkTreeCellColors, lightTreeArrowColors, lightTreeCellColors } from "../src/constants/wowTreeCellStyles";
import { darkWowToneColors, lightWowToneColors } from "../src/constants/wowToneColors";
import { CHARACTER_RENDER_BACKGROUND, CHARACTER_RENDER_FOREGROUND } from "../src/constants/wowCharacter";
import { GUILD_BANNER, GUILD_MEDALLION } from "../src/constants/wowGuild";
import { GUILD_HOME_COLORS, GUILD_TINT } from "../src/constants/wowGuildHome";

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

/** A translucent colour (#rrggbbaa or rgba()) laid over an opaque one, as the opaque colour it looks like. */
function blend(top: string, under: string): string {
  const argb = processColor(top);
  const base = processColor(under);
  if (typeof argb !== "number" || typeof base !== "number") throw new Error(`Not a color: ${top} / ${under}`);
  const alpha = ((argb >>> 24) & 0xff) / 255;
  const mix = [16, 8, 0].map((shift) => Math.round((((argb >>> shift) & 0xff) * alpha) + (((base >>> shift) & 0xff) * (1 - alpha))));
  return `rgb(${mix.join(",")})`;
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

  it.each(Object.entries(CLASS_COLORS))("a %s member's name is readable on the screen and its cards", (_className, color) => {
    // Names sit on the screen's background or a card, never on the muted fill.
    const name = colors === lightColors ? color.light : color.dark;
    expect(Math.min(contrast(name, colors.background), contrast(name, colors.card))).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it.each(["maxed", "partial", "open", "locked"] as const)("a %s spend cell's border is seen and its rank counter read on the card", (state) => {
    expect(contrast(cells[state].border, colors.card)).toBeGreaterThanOrEqual(AA_GRAPHIC);
    expect(contrast(cells[state].counter, colors.card)).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it.each(["met", "unmet"] as const)("a %s prerequisite arrow is seen on the card", (kind) => {
    expect(contrast(arrows[kind], colors.card)).toBeGreaterThanOrEqual(AA_GRAPHIC);
  });

  it("the hot races' VS and the shout-out's badge are readable on their tinted cards", () => {
    const mode = colors === lightColors ? "light" : "dark";
    const duel = blend(`${GUILD_HOME_COLORS.race}${GUILD_TINT.faint}`, colors.background);
    const shoutout = blend(`${GUILD_HOME_COLORS.shoutout}${GUILD_TINT.soft}`, colors.background);
    expect(contrast(GUILD_HOME_COLORS.raceText[mode], duel)).toBeGreaterThanOrEqual(AA_TEXT);
    expect(contrast(GUILD_HOME_COLORS.shoutoutBadge[mode], shoutout)).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it.each(Object.values(TONE_NAME))("%s text is readable", (tone) => {
    expect(Math.min(...surfaces.map((surface) => contrast(tones[tone], surface)))).toBeGreaterThanOrEqual(AA_TEXT);
  });
});

it("the picture's words are readable on its backdrop", () => {
  expect(contrast(CHARACTER_RENDER_FOREGROUND, CHARACTER_RENDER_BACKGROUND)).toBeGreaterThanOrEqual(AA_TEXT);
});

it.each(Object.entries(GUILD_BANNER_STYLES))("the %s banner's tinted chips and faction pill keep the words readable", (_faction, style) => {
  // The chip and pill backgrounds are a white tint over the banner colour (GUILD_BANNER.chipBackground), so the white words sit on a lighter fill than the banner's.
  const tinted = blend(GUILD_BANNER.chipBackground, style.color);
  expect(contrast(GUILD_BANNER.textColor, tinted)).toBeGreaterThanOrEqual(AA_TEXT);
});

it.each([...Object.entries(GUILD_BANNER_STYLES), ["fallback", GUILD_BANNER_FALLBACK] as const])("the %s guild banner's words are readable on its colour", (_faction, style) => {
  expect(contrast(GUILD_BANNER.textColor, style.color)).toBeGreaterThanOrEqual(AA_TEXT);
});

it.each(Object.entries(GUILD_TITLE_TIER_STYLES))("a %s title's medallion shows its icon and its rim", (_tier, style) => {
  expect(contrast(GUILD_MEDALLION.iconColor, style.fill)).toBeGreaterThanOrEqual(AA_TEXT);
  expect(contrast(style.accent, style.fill)).toBeGreaterThanOrEqual(AA_GRAPHIC);
});
