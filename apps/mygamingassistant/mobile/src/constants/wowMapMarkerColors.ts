/**
 * The marker colours, by the shared code's Tailwind fill class (`SERVICE_MARKER_CLASS`, the layer catalog): one
 * colour per kind of place, the same in light and dark mode because they sit on the map's art, not the page. Each
 * pin has a white ring, which is what sets it off the art; the colour tells the kinds apart, and the card names it.
 */
export const MAP_MARKER_COLORS: Readonly<Record<string, string>> = {
  "fill-violet-500": "#8b5cf6",
  "fill-fuchsia-600": "#c026d3",
  "fill-lime-600": "#65a30d",
  "fill-teal-500": "#14b8a6",
  "fill-slate-500": "#64748b",
  "fill-amber-700": "#b45309",
  "fill-sky-500": "#0ea5e9",
  "fill-yellow-500": "#eab308",
  "fill-orange-500": "#f97316",
  "fill-rose-500": "#f43f5e",
  "fill-emerald-600": "#059669",
  "fill-zinc-400": "#a1a1aa",
  "fill-stone-400": "#a8a29e",
  "fill-cyan-400": "#22d3ee",
  "fill-red-700": "#b91c1c",
  "fill-red-950": "#450a0a",
  "fill-indigo-400": "#818cf8",
  "fill-green-300": "#86efac",
  "fill-yellow-700": "#a16207",
  "fill-pink-500": "#ec4899",
};

/** A class the palette doesn't know yet. */
export const MAP_MARKER_FALLBACK = "#64748b";

/** The pins' ring, the player's dot and its halo. */
export const MAP_MARKER_RING = "#ffffff";
export const MAP_YOU_COLOR = "#2563eb";
export const MAP_YOU_HALO = "rgba(37, 99, 235, 0.3)";
/** Zone names on a continent: white with a dark outline, to read on any art. */
export const MAP_LABEL_TEXT = "#ffffff";
export const MAP_LABEL_DETAIL = "#fef3c7";
export const MAP_LABEL_SHADOW = "rgba(0, 0, 0, 0.9)";

/** A link's spot. */
export const MAP_DESTINATION_COLOR = "#dc2626";
