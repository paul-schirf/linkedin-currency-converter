/**
 * Loads and validates exchange rates from data/rates.csv.
 * The CSV is bundled into the Worker as text through the Text rule in wrangler.jsonc,
 * because Workers have no filesystem.
 */
import ratesCsv from "../data/rates.csv";

/** Every rate in the CSV is expressed per 1 unit of this currency. */
export const BASE_CURRENCY = "USD";

export interface RateTable {
  base: string;
  /** Latest as_of date found in the CSV, in YYYY-MM-DD form. */
  asOf: string;
  /** Units of each currency per 1 unit of the base currency. */
  rates: Map<string, number>;
}

const CODE_PATTERN = /^[A-Z]{3}$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Parses CSV text with the header `currency,rate,as_of`.
 * Blank lines are skipped and cells are trimmed. Row numbers in error messages
 * count the header as row 1.
 *
 * @throws Error on a wrong header, wrong column count, bad or duplicate code,
 *   non-numeric or non-positive rate, bad date, or a missing USD row with rate 1.
 */
export function parseRates(csv: string): RateTable {
  const lines = csv
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const header = lines.shift()?.split(",").map((c) => c.trim().toLowerCase());
  if (header?.join(",") !== "currency,rate,as_of") {
    throw new Error("rates.csv: header must be currency,rate,as_of");
  }

  const rates = new Map<string, number>();
  let asOf = "";

  for (const [index, line] of lines.entries()) {
    const row = index + 2;
    const cells = line.split(",").map((c) => c.trim());
    if (cells.length !== 3) {
      throw new Error(`rates.csv row ${row}: expected 3 columns`);
    }
    const [code, rawRate, date] = cells;
    if (!CODE_PATTERN.test(code)) {
      throw new Error(`rates.csv row ${row}: invalid currency code "${code}"`);
    }
    if (rates.has(code)) {
      throw new Error(`rates.csv row ${row}: duplicate currency "${code}"`);
    }
    const rate = Number(rawRate);
    if (rawRate === "" || !Number.isFinite(rate) || rate <= 0) {
      throw new Error(`rates.csv row ${row}: invalid rate "${rawRate}"`);
    }
    if (!DATE_PATTERN.test(date)) {
      throw new Error(`rates.csv row ${row}: invalid date "${date}"`);
    }
    rates.set(code, rate);
    if (date > asOf) asOf = date;
  }

  if (rates.get(BASE_CURRENCY) !== 1) {
    throw new Error(`rates.csv: ${BASE_CURRENCY} must be present with rate 1`);
  }

  return { base: BASE_CURRENCY, asOf, rates };
}

/** Parsed once per isolate, then reused by every request. */
let cached: RateTable | undefined;

/**
 * Returns the bundled rate table, parsing it on first use.
 * Throws if the CSV is invalid, which surfaces as a 500 INTERNAL_ERROR.
 */
export function getRates(): RateTable {
  cached ??= parseRates(ratesCsv);
  return cached;
}
