import type { RateTable } from "./rates";

/** Largest accepted amount. Larger values are rejected as INVALID_AMOUNT. */
export const MAX_AMOUNT = 1e12;

/** Currencies without minor units; their results round to whole numbers. */
const ZERO_DECIMAL_CURRENCIES = new Set(["JPY", "KRW"]);

export type ConversionErrorCode = "INVALID_AMOUNT" | "UNKNOWN_CURRENCY";

/** A conversion failure the caller can report. The HTTP layer maps it to a status code. */
export class ConversionError extends Error {
  constructor(
    readonly code: ConversionErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "ConversionError";
  }
}

/** Result of a successful conversion. */
export interface Conversion {
  from: string;
  to: string;
  amount: number;
  result: number;
  /** Direct from-to rate, rounded to 6 decimals (1 for the same currency). */
  rate: number;
  asOf: string;
}

/** Rounds half away from zero to the given number of decimals. */
function round(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Pure conversion with no HTTP code. Goes through the base currency:
 * amount / rate(from) * rate(to). The result is computed from the unrounded rates,
 * then rounded to 0 decimals for JPY and KRW and 2 for others.
 *
 * @param from Upper-case currency code.
 * @param to Upper-case currency code.
 * @throws ConversionError INVALID_AMOUNT if amount is not finite, negative or above
 *   MAX_AMOUNT; UNKNOWN_CURRENCY if a code is not in the table.
 */
export function convert(
  table: RateTable,
  from: string,
  to: string,
  amount: number,
): Conversion {
  if (!Number.isFinite(amount) || amount < 0 || amount > MAX_AMOUNT) {
    throw new ConversionError(
      "INVALID_AMOUNT",
      `Amount must be a number between 0 and ${MAX_AMOUNT}.`,
    );
  }
  const fromRate = table.rates.get(from);
  if (fromRate === undefined) {
    throw new ConversionError("UNKNOWN_CURRENCY", `Unknown currency: ${from}.`);
  }
  const toRate = table.rates.get(to);
  if (toRate === undefined) {
    throw new ConversionError("UNKNOWN_CURRENCY", `Unknown currency: ${to}.`);
  }

  if (from === to) {
    return { from, to, amount, result: amount, rate: 1, asOf: table.asOf };
  }

  const result = (amount / fromRate) * toRate;
  return {
    from,
    to,
    amount,
    result: round(result, ZERO_DECIMAL_CURRENCIES.has(to) ? 0 : 2),
    rate: round(toRate / fromRate, 6),
    asOf: table.asOf,
  };
}
