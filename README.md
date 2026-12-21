# LinkedIn Currency Converter

Currency converter API on Cloudflare Workers (TypeScript). Rates come from `data/rates.csv`, which is bundled into the Worker.

## Commands
- `npm install` installs dependencies.
- `npm run dev` starts the local server at http://localhost:8787.
- `npm test` runs the Vitest tests.
- `npm run typecheck` runs the TypeScript check.
- `npm run cf-typegen` regenerates `worker-configuration.d.ts` after changing `wrangler.jsonc`.
- `npm run deploy` deploys to Cloudflare (needs `wrangler login`).

## Endpoints
All responses are JSON and carry `Access-Control-Allow-Origin: *`. Only GET and OPTIONS are allowed.

- `GET /hello` returns `{ "message": "Hello, World!" }`.
- `GET /currencies` returns `{ "base": "USD", "asOf": "2026-09-30", "currencies": ["USD", "EUR", ...] }`.
- `GET /convert?from=USD&to=EUR&amount=100` returns
  `{ "from": "USD", "to": "EUR", "amount": 100, "result": 88.1, "rate": 0.881, "asOf": "2026-09-30" }`.

Errors use `{ "error": { "code": "...", "message": "..." } }`:
- 400 `MISSING_PARAMETER`, `INVALID_CURRENCY`, `INVALID_AMOUNT` (amount must be 0 to 1e12).
- 404 `UNKNOWN_CURRENCY`, `NOT_FOUND`.
- 405 `METHOD_NOT_ALLOWED` (with an `Allow` header).
- 500 `INTERNAL_ERROR`.

JPY and KRW results are rounded to whole units, the others to 2 decimals. Converting a currency to itself returns the amount unrounded with rate 1.

## Rates file
`data/rates.csv` has the header `currency,rate,as_of`. Each rate is the number of units of that currency per 1 USD. `USD` must be present with rate 1. Codes are 3 upper-case letters, dates are `YYYY-MM-DD`. The current values are quarterly rates effective 2026-09-30, taken from a source file that is not kept in this repo. That source had no ISO codes, so the 11 non-USD codes were mapped by hand: Euro Zone-Euro to EUR, Japan-Yen to JPY, United Kingdom-Pound to GBP, China-Renminbi to CNY, Australia-Dollar to AUD, Canada-Dollar to CAD, Switzerland-Franc to CHF, Hong Kong-Dollar to HKD, New Zealand-Dollar to NZD, Sweden-Krona to SEK, Korea-Won to KRW. A bad file makes every request return 500.

## Layout
- `src/index.ts` dispatches routes and handles errors.
- `src/routes/` has one handler per endpoint.
- `src/convert.ts` is the pure conversion logic.
- `src/rates.ts` parses and caches the CSV.
- `test/` has the Vitest tests.
