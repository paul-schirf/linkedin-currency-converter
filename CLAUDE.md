## Overview
This project implements a currency converter API that reads conversion rates from a CSV file. The API is built with TypeScript and designed to run both locally for development and on Cloudflare workers for production deployment. It supports multiple currencies and provides endpoints to convert amounts between different currencies.

## Technologies Used
- TypeScript
- Cloudflare Workers
- Wrangler CLI

## Project Layout
- `src/index.ts` routes requests; handlers live in `src/routes/`.
- `src/convert.ts` is pure conversion logic; `src/rates.ts` parses `data/rates.csv` (bundled as text via a `rules` entry in `wrangler.jsonc`).
- Use npm. Run `npm run typecheck` and `npm test` after changes. Do not run `npm run deploy` unless asked.
- See `README.md` for the API and `PLAN.md` for the implementation plan.

## Development Process
1. Before implementing, use DeepWiki's Ask Question tool to get latest information so that you write the code as per the latest library updates.
