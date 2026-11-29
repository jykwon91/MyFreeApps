/** The shared error route (platform_shared's client_errors_router). Open to signed-out visitors too. */
export const FRONTEND_ERRORS_PATH = "/api/errors";

// The route refuses a report over any of these, so a longer one is cut down first.
// They match platform_shared/core/client_error_constants.py.
export const FRONTEND_ERROR_MESSAGE_MAX_LENGTH = 1000;
export const FRONTEND_ERROR_STACK_MAX_LENGTH = 8000;
export const FRONTEND_ERROR_SCREEN_MAX_LENGTH = 200;

/** Stand-in for an error with no message, since the route needs one. */
export const FRONTEND_ERROR_NO_MESSAGE = "(no message)";
