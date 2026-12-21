import { ApiError } from "./errors";
import { errorResponse, noContentResponse } from "./http";
import { handleConvert } from "./routes/convert";
import { handleCurrencies } from "./routes/currencies";
import { handleHello } from "./routes/hello";

/** A route handler. Handlers throw ApiError for expected failures; the dispatcher turns it into a JSON response. */
type Handler = (request: Request, url: URL) => Response;

/** Exact-match path table. Add new endpoints here. */
const routes: Record<string, Handler> = {
  "/hello": handleHello,
  "/currencies": handleCurrencies,
  "/convert": handleConvert,
};

/**
 * Worker entry point. Only dispatches: it resolves the route, answers CORS
 * preflight, rejects non-GET methods, and maps every failure to the standard
 * JSON error shape. Business logic lives in src/routes and src/convert.ts.
 */
export default {
  async fetch(request: Request): Promise<Response> {
    try {
      const url = new URL(request.url);
      // Object.hasOwn avoids matching inherited keys such as "/constructor".
      const handler = Object.hasOwn(routes, url.pathname) ? routes[url.pathname] : undefined;
      if (!handler) {
        throw new ApiError(404, "NOT_FOUND", "Route not found.");
      }
      // Unknown paths 404 before the method check, so OPTIONS only succeeds on known routes.
      if (request.method === "OPTIONS") {
        return noContentResponse();
      }
      if (request.method !== "GET") {
        throw new ApiError(405, "METHOD_NOT_ALLOWED", "Method not allowed.", {
          Allow: "GET, OPTIONS",
        });
      }
      return handler(request, url);
    } catch (error) {
      if (error instanceof ApiError) {
        return errorResponse(error);
      }
      // Unexpected failure (e.g. a corrupt rates.csv). Log it, but never expose details to the client.
      console.error("Internal error:", error);
      return errorResponse(new ApiError(500, "INTERNAL_ERROR", "Internal server error."));
    }
  },
};
