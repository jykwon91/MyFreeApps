/** sRGB, each channel 0 to 1. */
export type Rgb = readonly [number, number, number];

export function hexToRgb(hex: string): Rgb {
  const channel = (start: number) => parseInt(hex.slice(start, start + 2), 16) / 255;
  return [channel(1), channel(3), channel(5)];
}

export function hslToRgb(h: number, s: number, l: number): Rgb {
  const sat = s / 100;
  const light = l / 100;
  const chroma = (1 - Math.abs(2 * light - 1)) * sat;
  const channel = (n: number) => {
    const k = (n + h / 30) % 12;
    return light - (chroma / 2) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [channel(0), channel(8), channel(4)];
}

export function toLinear(value: number): number {
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

/** What the `brightness(<factor>)` CSS filter (the website's hover state) does to a colour. */
export function brighten(rgb: Rgb, factor: number): Rgb {
  const [r, g, b] = rgb;
  return [Math.min(1, r * factor), Math.min(1, g * factor), Math.min(1, b * factor)];
}
