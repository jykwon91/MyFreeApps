import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CALENDAR_SOURCE_PALETTES } from "../constants/calendarSourceColors";
import type { CalendarThemeMode } from "../types/calendar/calendar-theme-mode";
import { colourDifference, hueAndChroma, type Vision } from "./helpers/colourVision";
import { contrast } from "./helpers/contrast";
import { brighten, hexToRgb, hslToRgb, type Rgb } from "./helpers/rgb";

/** WCAG 1.4.11: a graphic needed to tell sources apart must reach 3:1 against what it sits on. */
const MIN_SWATCH_CONTRAST = 3;
/** WCAG 1.4.3: the 11-12px label drawn on a fill. */
const MIN_LABEL_CONTRAST = 4.5;
/** The website's `hover:brightness-110` on bars; the label must still pass on the brightened fill. */
const HOVER_BRIGHTNESS = 1.1;
/** CIEDE2000 between any two sources' fills, as seen with every colour-vision type below (about 2.3 is just noticeable). */
const MIN_COLOUR_DIFFERENCE = 10;
const VISIONS: Vision[] = ["normal", "protanopia", "deuteranopia", "tritanopia"];
/** A source keeps its colour family when the theme flips: its hue moves by less than this many degrees. */
const MAX_HUE_SHIFT = 40;
/** Below this chroma a colour is a neutral grey and has no family to keep. */
const NEUTRAL_CHROMA = 10;
const MODES: CalendarThemeMode[] = ["light", "dark"];
const WEB_CSS = resolve(__dirname, "../../../frontend/src/index.css");
const PHONE_COLORS = resolve(__dirname, "../../../../../packages/shared-mobile/src/theme/colors.ts");
/** Everything a swatch can sit on: the page, a card or dialog, and the muted/secondary fill of a hovered, pressed or selected row. */
const SURFACES = ["background", "card", "muted", "secondary"] as const;

type SurfaceName = (typeof SURFACES)[number];

/** The colour of a surface, in the light and dark theme (in that order), from the real stylesheet or theme file. */
function surfaceColours(source: string, name: SurfaceName, pattern: (name: string) => RegExp): Rgb[] {
  return [...source.matchAll(pattern(name))].map((m) => hslToRgb(Number(m[1]), Number(m[2]), Number(m[3])));
}

const webCss = readFileSync(WEB_CSS, "utf8");
const phoneColors = readFileSync(PHONE_COLORS, "utf8");
const webPattern = (name: string) => new RegExp(`--${name}:\\s*([\\d.]+)\\s+([\\d.]+)%\\s+([\\d.]+)%`, "g");
const phonePattern = (name: string) => new RegExp(`^\\s*${name}:\\s*"hsl\\(([\\d.]+),\\s*([\\d.]+)%,\\s*([\\d.]+)%\\)"`, "gm");

const PLATFORMS = [
  { platform: "web", source: webCss, pattern: webPattern, hover: true },
  { platform: "phone", source: phoneColors, pattern: phonePattern, hover: false },
] as const;

function palette(mode: CalendarThemeMode) {
  const { label, sources, unknown } = CALENDAR_SOURCE_PALETTES[mode];
  return { label: hexToRgb(label), fills: Object.entries({ ...sources, unknown }).map(([name, hex]) => [name, hexToRgb(hex)] as const) };
}

describe("calendar source colours", () => {
  it("reads every surface from the real web and phone themes", () => {
    for (const { source, pattern } of PLATFORMS) {
      for (const name of SURFACES) expect(surfaceColours(source, name, pattern)).toHaveLength(2);
    }
  });

  for (const { platform, source, pattern, hover } of PLATFORMS) {
    MODES.forEach((mode, modeIndex) => {
      const { label, fills } = palette(mode);
      for (const surface of SURFACES) {
        const background = surfaceColours(source, surface, pattern)[modeIndex]!;
        for (const [name, fill] of fills) {
          it(`${name} is at least ${MIN_SWATCH_CONTRAST}:1 on the ${platform} ${mode} ${surface}`, () => {
            expect(contrast(fill, background)).toBeGreaterThanOrEqual(MIN_SWATCH_CONTRAST);
          });
        }
      }
      for (const [name, fill] of fills) {
        it(`the ${mode} label is at least ${MIN_LABEL_CONTRAST}:1 on ${name} (${platform})`, () => {
          expect(contrast(label, fill)).toBeGreaterThanOrEqual(MIN_LABEL_CONTRAST);
          if (hover) expect(contrast(label, brighten(fill, HOVER_BRIGHTNESS))).toBeGreaterThanOrEqual(MIN_LABEL_CONTRAST);
        });
      }
    });
  }

  for (const mode of MODES) {
    const { fills } = palette(mode);
    for (const vision of VISIONS) {
      it(`every pair of ${mode} fills differs by CIEDE2000 ${MIN_COLOUR_DIFFERENCE} under ${vision}`, () => {
        const tooClose: string[] = [];
        fills.forEach(([nameA, a], i) => {
          for (const [nameB, b] of fills.slice(i + 1)) {
            const difference = colourDifference(a, b, vision);
            if (difference < MIN_COLOUR_DIFFERENCE) tooClose.push(`${nameA}/${nameB} ${difference.toFixed(1)}`);
          }
        });
        expect(tooClose).toEqual([]);
      });
    }
  }

  it(`keeps every source in one colour family in both themes (hue within ${MAX_HUE_SHIFT} degrees)`, () => {
    const shifted: string[] = [];
    for (const [name, light] of palette("light").fills) {
      const dark = palette("dark").fills.find(([darkName]) => darkName === name)![1];
      const [a, b] = [hueAndChroma(light), hueAndChroma(dark)];
      if (a.chroma < NEUTRAL_CHROMA && b.chroma < NEUTRAL_CHROMA) continue;
      const shift = Math.abs(((a.hue - b.hue + 540) % 360) - 180);
      if (shift >= MAX_HUE_SHIFT) shifted.push(`${name} ${shift.toFixed(0)}`);
    }
    expect(shifted).toEqual([]);
  });
});
