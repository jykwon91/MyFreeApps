/** React Native's global JS error handler (ErrorUtils). `isFatal` errors end the app after it returns. */
export type GlobalErrorHandler = (error: unknown, isFatal?: boolean) => void;
