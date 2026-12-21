import { ConversionError, convert } from "../convert";
import { ApiError } from "../errors";
import { jsonResponse } from "../http";
import { getRates } from "../rates";

/** Accepts either case; handleConvert upper-cases the code afterwards. */
const CODE_PATTERN = /^[A-Za-z]{3}$/;
/**
 * Plain decimal numbers only, with optional sign and exponent. Stricter than Number(),
 * which would accept "", "0x10" and "Infinity".
 */
const NUMBER_PATTERN = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;

/** Returns the trimmed query parameter, or throws 400 MISSING_PARAMETER if absent or blank. */
function requireParam(url: URL, name: string): string {
  const value = url.searchParams.get(name)?.trim();
  if (!value) {
    throw new ApiError(400, "MISSING_PARAMETER", `Missing required parameter: ${name}.`);
  }
  return value;
}

/** Validates a 3-letter code (400 INVALID_CURRENCY) and returns it upper-cased. */
function parseCode(value: string, name: string): string {
  if (!CODE_PATTERN.test(value)) {
    throw new ApiError(400, "INVALID_CURRENCY", `Parameter "${name}" must be a 3-letter currency code.`);
  }
  return value.toUpperCase();
}

/**
 * GET /convert?from=USD&to=EUR&amount=100
 * Validates input, then delegates to convert(). Conversion errors map to
 * 404 for UNKNOWN_CURRENCY and 400 for anything else. Cached for 60 seconds.
 */
export function handleConvert(_request: Request, url: URL): Response {
  const rawFrom = requireParam(url, "from");
  const rawTo = requireParam(url, "to");
  const rawAmount = requireParam(url, "amount");

  const from = parseCode(rawFrom, "from");
  const to = parseCode(rawTo, "to");
  if (!NUMBER_PATTERN.test(rawAmount)) {
    throw new ApiError(400, "INVALID_AMOUNT", "Parameter \"amount\" must be a number.");
  }

  try {
    const result = convert(getRates(), from, to, Number(rawAmount));
    return jsonResponse(result, 200, { "Cache-Control": "public, max-age=60" });
  } catch (error) {
    if (error instanceof ConversionError) {
      throw new ApiError(error.code === "UNKNOWN_CURRENCY" ? 404 : 400, error.code, error.message);
    }
    throw error;
  }
}
