const unmockedUrls: string[] = [];
let isAllowed = false;

/** Records a network call no test mocked. */
export function recordUnmockedFetch(url: string): void {
  unmockedUrls.push(url);
}

/** The addresses called without a mock since the test began. */
export function unmockedFetches(): readonly string[] {
  return unmockedUrls;
}

/** For a test that expects its network call to fail: it opts out of the check that no call went unmocked. */
export function allowUnmockedFetch(): void {
  isAllowed = true;
}

export function isUnmockedFetchAllowed(): boolean {
  return isAllowed;
}

export function resetUnmockedFetches(): void {
  unmockedUrls.length = 0;
  isAllowed = false;
}
