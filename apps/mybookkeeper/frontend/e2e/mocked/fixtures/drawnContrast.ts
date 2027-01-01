import type { Locator } from "@playwright/test";

/**
 * Contrast of one bar's or pill's text colour against its fill as drawn now: the website's hover
 * `brightness()` filter scales the fill, so it's applied here the way the browser paints it.
 */
export async function drawnContrast(element: Locator): Promise<{ source: string; ratio: number }> {
  return element.evaluate((node) => {
    const channel = (value: number) => {
      const v = value / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    const luminance = (rgb: number[]) => 0.2126 * channel(rgb[0]!) + 0.7152 * channel(rgb[1]!) + 0.0722 * channel(rgb[2]!);
    const parse = (css: string) => (css.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
    const style = getComputedStyle(node);
    const brightness = Number(/brightness\(([\d.]+)\)/.exec(style.filter)?.[1] ?? 1);
    const fill = parse(style.backgroundColor).map((v) => Math.min(255, v * brightness));
    const [hi, lo] = [luminance(parse(style.color)), luminance(fill)].sort((x, y) => y - x);
    return { source: node.getAttribute("data-source") ?? "", ratio: (hi! + 0.05) / (lo! + 0.05) };
  });
}
