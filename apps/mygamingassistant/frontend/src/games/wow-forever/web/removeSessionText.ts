/** Removes a sessionStorage value; blocked storage kept nothing, so there is nothing to remove. */
export function removeSessionText(key: string): void {
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // Blocked.
  }
}
