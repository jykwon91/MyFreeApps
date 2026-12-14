/**
 * A request that failed. The message holds the method, path, status and the
 * server's error code only: bodies hold guild members' names and gear.
 */
export class ApiError extends Error {
  constructor(method: string, path: string, status: number | null, code?: string) {
    super(`${method} ${path}: ${status === null ? 'no response' : `HTTP ${status}`}${code ? ` ${code}` : ''}`);
    this.name = 'ApiError';
  }
}
