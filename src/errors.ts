/**
 * An expected, client-facing failure. Thrown by route handlers and rendered by
 * errorResponse() as { "error": { "code", "message" } } with the given status.
 *
 * @param status HTTP status code, such as 400, 404 or 405.
 * @param code Stable machine-readable code, such as "MISSING_PARAMETER".
 * @param message Human-readable text. Must not contain internal details.
 * @param headers Extra response headers, such as Allow on a 405.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly headers: Record<string, string> = {},
  ) {
    super(message);
    this.name = "ApiError";
  }
}
