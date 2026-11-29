import { CLIENT_ERRORS_PATH } from "@platform/core/constants/clientErrors";

/** The shared error route (platform_shared's client_errors_router). Open to signed-out visitors too. */
export const FRONTEND_ERRORS_PATH = `/api${CLIENT_ERRORS_PATH}`;

/** No more than this many are sent per page load, so an error in a render loop can't flood the server. */
export const FRONTEND_ERRORS_PER_PAGE_MAX = 20;
