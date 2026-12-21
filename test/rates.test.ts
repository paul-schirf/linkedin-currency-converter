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
