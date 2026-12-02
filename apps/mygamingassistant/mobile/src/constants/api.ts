/** Override with EXPO_PUBLIC_API_BASE_URL to run against a local backend. */
export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL ?? "https://mygamingassistant.myfreeapps.org/api";

/** The website's address: lineup pictures and clips are served from it. */
export const WEB_BASE_URL = process.env.EXPO_PUBLIC_WEB_BASE_URL ?? "https://mygamingassistant.myfreeapps.org";
