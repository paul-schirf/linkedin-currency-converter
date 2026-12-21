import { jsonResponse } from "../http";
import { getRates } from "../rates";

/** GET /currencies: base currency, rates date and supported codes. Cached for 1 hour. */
export function handleCurrencies(): Response {
  const table = getRates();
  return jsonResponse(
    { base: table.base, asOf: table.asOf, currencies: [...table.rates.keys()] },
    200,
    { "Cache-Control": "public, max-age=3600" },
  );
}
