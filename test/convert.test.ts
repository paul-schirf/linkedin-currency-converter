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

const edgeTable = parseRates(
  "currency,rate,as_of\nUSD,1,2026-01-01\nAAA,1,2026-01-01\nEUR,0.925,2026-01-01\nKRW,1355,2026-01-01\nJPY,150,2026-01-01\nBIG,1e9,2026-01-01\n",
);

describe("convert edge cases", () => {
  it("rounds half-way values up to the next cent", () => {
    expect(convert(edgeTable, "USD", "AAA", 0.125).result).toBe(0.13);
    expect(convert(edgeTable, "USD", "AAA", 0.124).result).toBe(0.12);
    expect(convert(edgeTable, "USD", "AAA", 0.126).result).toBe(0.13);
  });

  it("rounds half-way values up to the next whole unit for zero-decimal currencies", () => {
    expect(convert(edgeTable, "USD", "JPY", 0.01).result).toBe(2); // 1.5
    expect(convert(edgeTable, "USD", "JPY", 0.003).result).toBe(0); // 0.45
    expect(convert(edgeTable, "USD", "KRW", 0.0004).result).toBe(1); // 0.542
  });

  it("uses whole units for JPY and KRW only as the target", () => {
    expect(convert(edgeTable, "JPY", "USD", 1).result).toBe(0.01);
    expect(convert(edgeTable, "JPY", "KRW", 1).result).toBe(9);
  });

  it("handles the maximum amount without losing integer precision", () => {
    expect(convert(edgeTable, "USD", "KRW", 1e12).result).toBe(1.355e15);
    expect(convert(edgeTable, "USD", "EUR", 1e12).result).toBe(9.25e11);
    expect(Number.isFinite(convert(edgeTable, "USD", "BIG", 1e12).result)).toBe(true);
  });

  it("returns 0 for tiny amounts and for zero", () => {
    expect(convert(edgeTable, "USD", "EUR", 1e-9).result).toBe(0);
    expect(convert(edgeTable, "KRW", "USD", 0).result).toBe(0);
    expect(convert(edgeTable, "USD", "USD", 0)).toMatchObject({ result: 0, rate: 1 });
  });

  it("accepts the exact maximum and rejects the next float above it", () => {
    expect(() => convert(edgeTable, "USD", "EUR", 1e12)).not.toThrow();
    expect(() => convert(edgeTable, "USD", "EUR", 1e12 + 1)).toThrow(/between 0 and/);
  });

  it("reports the right error code for each failure", () => {
    expect(() => convert(edgeTable, "USD", "EUR", -0.01)).toThrow(expect.objectContaining({ code: "INVALID_AMOUNT" }));
    expect(() => convert(edgeTable, "USD", "XXX", 1)).toThrow(expect.objectContaining({ code: "UNKNOWN_CURRENCY" }));
  });

  it("checks the amount before the currencies", () => {
    expect(() => convert(edgeTable, "XXX", "YYY", -1)).toThrow(expect.objectContaining({ code: "INVALID_AMOUNT" }));
  });

  it("names the first unknown currency", () => {
    expect(() => convert(edgeTable, "XXX", "YYY", 1)).toThrow(/XXX/);
  });

  it("does not accept lower-case codes (callers must normalise)", () => {
    expect(() => convert(edgeTable, "usd", "EUR", 1)).toThrow(expect.objectContaining({ code: "UNKNOWN_CURRENCY" }));
  });

  it("rounds the rate to 6 decimals and is not affected by amount", () => {
    expect(convert(edgeTable, "EUR", "USD", 1).rate).toBe(1.081081);
    expect(convert(edgeTable, "EUR", "USD", 999).rate).toBe(1.081081);
  });

  it("is symmetric through the base currency", () => {
    const direct = convert(edgeTable, "EUR", "JPY", 100).result;
    const viaBase = convert(edgeTable, "USD", "JPY", convert(edgeTable, "EUR", "USD", 100).result).result;
    expect(Math.abs(direct - viaBase)).toBeLessThanOrEqual(2);
  });

  it("returns the table's asOf date", () => {
    expect(convert(edgeTable, "USD", "EUR", 1).asOf).toBe("2026-01-01");
  });

  it("does not mutate the rate table", () => {
    const before = JSON.stringify([...edgeTable.rates]);
    convert(edgeTable, "USD", "EUR", 5);
    expect(JSON.stringify([...edgeTable.rates])).toBe(before);
  });
});
