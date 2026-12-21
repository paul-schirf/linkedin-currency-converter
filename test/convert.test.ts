import { describe, expect, it } from "vitest";
import { ConversionError, convert } from "../src/convert";
import { parseRates } from "../src/rates";

const table = parseRates(
  "currency,rate,as_of\nUSD,1,2026-01-01\nEUR,0.925,2026-01-01\nJPY,150,2026-01-01\nGBP,0.8,2026-01-01\n",
);

describe("convert", () => {
  it("converts from the base currency", () => {
    expect(convert(table, "USD", "EUR", 100)).toEqual({
      from: "USD", to: "EUR", amount: 100, result: 92.5, rate: 0.925, asOf: "2026-01-01",
    });
  });

  it("converts cross rates through the base", () => {
    const r = convert(table, "EUR", "GBP", 100);
    expect(r.result).toBe(86.49);
    expect(r.rate).toBe(0.864865);
  });

  it("returns the same amount for the same currency", () => {
    const r = convert(table, "EUR", "EUR", 12.34);
    expect(r.result).toBe(12.34);
    expect(r.rate).toBe(1);
  });

  it("does not round the amount for the same currency", () => {
    expect(convert(table, "USD", "USD", 1.234).result).toBe(1.234);
  });

  it("rounds 2-decimal currencies to cents", () => {
    expect(convert(table, "USD", "EUR", 1.234).result).toBe(1.14);
  });

  it("handles zero", () => {
    expect(convert(table, "USD", "EUR", 0).result).toBe(0);
  });

  it("rounds zero-decimal currencies to whole units", () => {
    expect(convert(table, "USD", "JPY", 1.234).result).toBe(185);
  });

  it.each([-1, Number.NaN, Infinity, 1e12 + 1])("rejects amount %s", (amount) => {
    expect(() => convert(table, "USD", "EUR", amount)).toThrow(ConversionError);
  });

  it("rejects unknown currencies", () => {
    expect(() => convert(table, "USD", "XXX", 1)).toThrow(/Unknown currency: XXX/);
    expect(() => convert(table, "XXX", "USD", 1)).toThrow(ConversionError);
  });
});
