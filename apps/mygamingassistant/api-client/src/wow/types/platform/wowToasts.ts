/** Short messages shown over the page, each app's own way. */
export interface WowToasts {
  success: (message: string) => void;
  error: (message: string) => void;
}
