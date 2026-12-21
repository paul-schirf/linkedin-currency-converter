import { describe, expect, it } from "vitest";
import { getRates, parseRates } from "../src/rates";

const header = "currency,rate,as_of\n";

describe("parseRates", () => {
  it("parses valid rows, ignoring blank lines and spaces", () => {
    const table = parseRates(`${header}\nUSD, 1, 2026-01-01\n\nEUR,0.9,2026-01-02\r\n`);
    expect(table.rates.get("EUR")).toBe(0.9);
    expect(table.asOf).toBe("2026-01-02");
  });

  it.each([
    ["bad header", "code,rate\nUSD,1"],
    ["wrong column count", `${header}USD,1`],
    ["bad code", `${header}USD,1,2026-01-01\nEURO,1,2026-01-01`],
    ["lowercase code", `${header}USD,1,2026-01-01\neur,1,2026-01-01`],
    ["duplicate", `${header}USD,1,2026-01-01\nUSD,1,2026-01-01`],
    ["zero rate", `${header}USD,1,2026-01-01\nEUR,0,2026-01-01`],
    ["negative rate", `${header}USD,1,2026-01-01\nEUR,-2,2026-01-01`],
    ["non-numeric rate", `${header}USD,1,2026-01-01\nEUR,abc,2026-01-01`],
    ["bad date", `${header}USD,1,2026-01-01\nEUR,1,01/01/2026`],
    ["missing base", `${header}EUR,1,2026-01-01`],
    ["base not 1", `${header}USD,2,2026-01-01`],
  ])("rejects %s", (_name, csv) => {
    expect(() => parseRates(csv)).toThrow();
  });
});

describe("bundled rates.csv", () => {
  it("has the 12 expected currencies", () => {
    const table = getRates();
    expect([...table.rates.keys()]).toEqual([
      "USD", "EUR", "JPY", "GBP", "CNY", "AUD", "CAD", "CHF", "HKD", "NZD", "SEK", "KRW",
    ]);
  });
});

describe("parseRates failure reasons", () => {
  const ok = `${header}USD,1,2026-01-01\n`;

  it.each([
    ["bad header", "code,rate\nUSD,1", /header/],
    ["empty file", "", /header/],
    ["header only", header, /USD must be present/],
    ["wrong column count", `${ok}EUR,1`, /row 3.*3 columns/],
    ["extra column", `${ok}EUR,1,2026-01-01,x`, /row 3.*3 columns/],
    ["bad code", `${ok}EURO,1,2026-01-01`, /invalid currency code "EURO"/],
    ["lowercase code", `${ok}eur,1,2026-01-01`, /invalid currency code "eur"/],
    ["quoted code", `${ok}"EUR",1,2026-01-01`, /invalid currency code/],
    ["empty code", `${ok},1,2026-01-01`, /invalid currency code/],
    ["duplicate", `${ok}USD,1,2026-01-01`, /duplicate currency "USD"/],
    ["zero rate", `${ok}EUR,0,2026-01-01`, /invalid rate "0"/],
    ["negative rate", `${ok}EUR,-2,2026-01-01`, /invalid rate "-2"/],
    ["empty rate", `${ok}EUR,,2026-01-01`, /invalid rate ""/],
    ["non-numeric rate", `${ok}EUR,abc,2026-01-01`, /invalid rate "abc"/],
    ["infinite rate", `${ok}EUR,Infinity,2026-01-01`, /invalid rate/],
    ["NaN rate", `${ok}EUR,NaN,2026-01-01`, /invalid rate/],
    ["rate overflowing to Infinity", `${ok}EUR,1e999,2026-01-01`, /invalid rate/],
    ["comma decimal", `${ok}EUR,"0,9",2026-01-01`, /3 columns/],
    ["date with slashes", `${ok}EUR,1,01/01/2026`, /invalid date/],
    ["empty date", `${ok}EUR,1,`, /invalid date/],
    ["datetime", `${ok}EUR,1,2026-01-01T00:00:00Z`, /invalid date/],
    ["missing base", `${header}EUR,1,2026-01-01`, /USD must be present/],
    ["base not 1", `${header}USD,2,2026-01-01`, /USD must be present/],
  ])("%s", (_name, csv, message) => {
    expect(() => parseRates(csv)).toThrow(message);
  });

  it("reports the correct row number, counting the header and ignoring blank lines", () => {
    expect(() => parseRates(`${ok}\n\nEUR,abc,2026-01-01`)).toThrow(/row 3/);
  });
});

describe("parseRates accepted input", () => {
  it("accepts a file with only the base currency", () => {
    const table = parseRates(`${header}USD,1,2026-05-05`);
    expect([...table.rates.keys()]).toEqual(["USD"]);
    expect(table.asOf).toBe("2026-05-05");
  });

  it("accepts a UTF-8 byte order mark before the header", () => {
    expect(parseRates(`\uFEFF${header}USD,1,2026-01-01`).rates.size).toBe(1);
  });

  it("accepts a header with different case and spaces", () => {
    expect(parseRates(" Currency , RATE , As_Of \nUSD,1,2026-01-01").rates.size).toBe(1);
  });

  it("accepts CRLF, LF and a missing final newline", () => {
    for (const eol of ["\r\n", "\n"]) {
      const csv = ["currency,rate,as_of", "USD,1,2026-01-01", "EUR,0.9,2026-01-01"].join(eol);
      expect(parseRates(csv).rates.get("EUR")).toBe(0.9);
    }
  });

  it("accepts exponent notation and many decimals", () => {
    const table = parseRates(`${header}USD,1,2026-01-01\nKRW,1.355e3,2026-01-01\nEUR,0.123456789,2026-01-01`);
    expect(table.rates.get("KRW")).toBe(1355);
    expect(table.rates.get("EUR")).toBe(0.123456789);
  });

  it("uses the latest date as asOf, whatever the row order", () => {
    const table = parseRates(`${header}EUR,0.9,2026-03-01\nUSD,1,2026-01-01\nGBP,0.8,2026-02-01`);
    expect(table.asOf).toBe("2026-03-01");
  });

  it("keeps the row order of the file", () => {
    const table = parseRates(`${header}USD,1,2026-01-01\nGBP,0.8,2026-01-01\nEUR,0.9,2026-01-01`);
    expect([...table.rates.keys()]).toEqual(["USD", "GBP", "EUR"]);
  });

  it("allows a non-base currency to have rate 1", () => {
    expect(parseRates(`${header}USD,1,2026-01-01\nAAA,1,2026-01-01`).rates.get("AAA")).toBe(1);
  });

  it("returns USD as the base", () => {
    expect(parseRates(`${header}USD,1,2026-01-01`).base).toBe("USD");
  });
});

describe("bundled rates.csv", () => {
  it("has positive finite rates, a valid date and USD at 1", () => {
    const table = getRates();
    expect(table.rates.get("USD")).toBe(1);
    expect(table.asOf).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const rate of table.rates.values()) {
      expect(Number.isFinite(rate)).toBe(true);
      expect(rate).toBeGreaterThan(0);
    }
  });

  it("is parsed once and cached", () => {
    expect(getRates()).toBe(getRates());
  });
});
