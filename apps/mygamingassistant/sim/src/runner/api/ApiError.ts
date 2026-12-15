/**
 * A request that failed. The message holds the method, path, status, the server's error code and,
 * for a refused post, where and what each validation error was (`validationProblems`) only: bodies
 * hold guild members' names and gear.
 */
export class ApiError extends Error {
  /** The server's error code, when it gave one. */
  readonly code: string | undefined;

  constructor(
    method: string,
    path: string,
    status: number | null,
    code?: string,
    /** A 422's validation errors, as `<field path>: <error type>`. */
    problems: readonly string[] = [],
  ) {
    const reply = status === null ? 'no response' : `HTTP ${status}`;
    super(`${method} ${path}: ${reply}${code ? ` ${code}` : ''}${problems.length ? ` ${problems.join('; ')}` : ''}`);
    this.name = 'ApiError';
    this.code = code;
  }
}
