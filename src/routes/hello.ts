import { jsonResponse } from "../http";

/** GET /hello: health check. */
export function handleHello(): Response {
  return jsonResponse({ message: "Hello, World!" });
}
