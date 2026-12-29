import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CALENDAR_SOURCE_COLORS, CALENDAR_UNKNOWN_SOURCE_COLOR } from "../constants/calendarSourceColors";

/** WCAG 1.4.11: a graphic needed to tell sources apart must reach 3:1 against what it sits on. */
const MIN_CONTRAST = 3;
const WEB_CSS = resolve(__dirname, "../../../frontend/src/index.css");
const PHONE_COLORS = resolve(__dirname, "../../../../../packages/shared-mobile/src/theme/colors.ts");

type Rgb = [number, number, number];

function hslToRgb(h: number, s: number, l: number): Rgb {
  const sat = s / 100;
  const light = l / 100;
  const chroma = (1 - Math.abs(2 * light - 1)) * sat;
  const channel = (n: number) => {
    const k = (n + h / 30) % 12;
    return light - (chroma / 2) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [channel(0), channel(8), channel(4)];
}

function hexToRgb(hex: string): Rgb {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as Rgb;
}

function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

function backgroundsIn(source: string, pattern: RegExp): Rgb[] {
  return [...source.matchAll(pattern)].map((m) => hslToRgb(Number(m[1]), Number(m[2]), Number(m[3])));
}

const webBackgrounds = backgroundsIn(readFileSync(WEB_CSS, "utf8"), /--background:\s*([\d.]+)\s+([\d.]+)%\s+([\d.]+)%/g);
const phoneBackgrounds = backgroundsIn(readFileSync(PHONE_COLORS, "utf8"), /^\s*background:\s*"hsl\(([\d.]+),\s*([\d.]+)%,\s*([\d.]+)%\)"/gm);
const THEMES = [
  ["web light", webBackgrounds[0]],
  ["web dark", webBackgrounds[1]],
  ["phone light", phoneBackgrounds[0]],
  ["phone dark", phoneBackgrounds[1]],
] as const;
const SWATCHES = Object.entries({ ...CALENDAR_SOURCE_COLORS, unknown: CALENDAR_UNKNOWN_SOURCE_COLOR });

describe("calendar source swatch contrast", () => {
  it("reads each theme's background from the real web and phone themes", () => {
    expect(webBackgrounds).toHaveLength(2);
    expect(phoneBackgrounds).toHaveLength(2);
  });

  for (const [theme, background] of THEMES) {
    for (const [source, color] of SWATCHES) {
      it(`${source} is at least ${MIN_CONTRAST}:1 on the ${theme} background`, () => {
        expect(contrast(hexToRgb(color), background)).toBeGreaterThanOrEqual(MIN_CONTRAST);
      });
    }
  }
});
