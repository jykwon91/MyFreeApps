/**
 * Color per source. `manual` is rendered with a hatched overlay (see
 * the grid component) — this map gives its base background.
 *
 * Choices are tuned to be distinguishable on white and dark themes
 * without being knockoffs of any channel's brand exactly. Airbnb
 * coral leans more terracotta; VRBO blue leans more navy.
 */
export const CALENDAR_SOURCE_COLORS: Record<string, string> = {
  airbnb: "#e8615e",          // coral, distinct from Airbnb's #FF5A5F
  vrbo: "#2563eb",            // royal blue
  furnished_finder: "#0d9488", // teal
  rotating_room: "#7c3aed",   // purple
  direct: "#6b7280",          // slate gray
  manual: "#475569",          // darker slate; hatched overlay added in CSS
  lease: "#b45309",           // amber-700; warm, and unlike every channel hue
};

/**
 * Fallback color for unknown source slugs (e.g., a channel added on
 * the backend before the frontend is updated). Slightly lighter than
 * `direct` so it stands out as "I don't know what this is."
 */
export const CALENDAR_UNKNOWN_SOURCE_COLOR = "#94a3b8";
