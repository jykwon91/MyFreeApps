/** The line under a chip row that has nothing to pick yet: that it is loading, or that it failed. Nothing once it has loaded. */
export function loadHint(isLoading: boolean, hasFailed: boolean, loadingText: string, failedText: string): string | undefined {
  if (isLoading) return loadingText;
  return hasFailed ? failedText : undefined;
}
