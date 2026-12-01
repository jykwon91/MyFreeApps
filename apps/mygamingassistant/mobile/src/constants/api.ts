/** Override with EXPO_PUBLIC_API_BASE_URL to run against a local backend. */
export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL ?? "https://mygamingassistant.myfreeapps.org/api";

/** The website: every page the app doesn't have a screen for yet opens there. */
export const WEB_BASE_URL = process.env.EXPO_PUBLIC_WEB_BASE_URL ?? "https://mygamingassistant.myfreeapps.org";
