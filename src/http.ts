import { ApiError } from "./errors";

/**
 * CORS headers added to every response. The data is public and read-only, so any
 * origin is allowed, with GET and OPTIONS only and no credentials. This is the one
 * place to restrict or remove CORS.
 */
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

/** Builds a JSON response with CORS headers. Extra `headers` override the CORS defaults. */
export function jsonResponse(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return Response.json(body, { status, headers: { ...CORS_HEADERS, ...headers } });
}

/** Renders an ApiError in the standard error shape, with its status and headers. */
export function errorResponse(error: ApiError): Response {
  return jsonResponse(
    { error: { code: error.code, message: error.message } },
    error.status,
    error.headers,
  );
}

/** 204 reply to an OPTIONS preflight: CORS headers and no body. */
export function noContentResponse(): Response {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}
