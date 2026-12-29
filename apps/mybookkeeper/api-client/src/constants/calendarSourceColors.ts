/**
 * Color per source. `manual` is drawn with a hatched overlay (see
 * `calendarHatch`) — this map gives its base background.
 *
 * Every value keeps at least 3:1 contrast (WCAG 1.4.11) against both themes'
 * page background, white and hsl(222.2 84% 4.9%); `calendarSourceContrast.test.ts`
 * fails the build if one slips. Airbnb coral leans more terracotta; VRBO blue
 * leans more navy.
 */
export const CALENDAR_SOURCE_COLORS: Record<string, string> = {
  airbnb: "#e8615e",          // coral, distinct from Airbnb's #FF5A5F
  vrbo: "#2563eb",            // royal blue
  furnished_finder: "#0d9488", // teal
  rotating_room: "#7c3aed",   // purple
  direct: "#6b7280",          // slate gray
  manual: "#4d7c0f",          // olive green (lime-700): the old slate #475569 was 2.64:1 on dark; hatched overlay as well
  lease: "#b45309",           // amber-700; warm, and unlike every channel hue
};

/**
 * Fallback color for unknown source slugs (e.g., a channel added on
 * the backend before the frontend is updated). Lighter than
 * `direct` so it stands out as "I don't know what this is", yet still 3:1
 * on white (the old #94a3b8 was 2.56:1).
 */
export const CALENDAR_UNKNOWN_SOURCE_COLOR = "#7f8ea3";
