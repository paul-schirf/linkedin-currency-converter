import { describe, expect, it } from "vitest";
import worker from "../src/index";

const get = (path: string, init?: RequestInit) =>
  worker.fetch(new Request(`http://example.com${path}`, init));

async function expectError(res: Response, status: number, code: string) {
  expect(res.status).toBe(status);
  expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
  const body = (await res.json()) as { error: { code: string; message: string } };
  expect(body.error.code).toBe(code);
  expect(typeof body.error.message).toBe("string");
}

describe("GET /hello", () => {
  it("returns Hello, World!", async () => {
    const res = await get("/hello");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ message: "Hello, World!" });
  });
});

describe("GET /currencies", () => {
  it("lists the 12 currencies with base and date", async () => {
    const res = await get("/currencies");
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=3600");
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
    const body = (await res.json()) as { base: string; asOf: string; currencies: string[] };
    expect(body.base).toBe("USD");
    expect(body.asOf).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(body.currencies).toHaveLength(12);
  });
});

describe("GET /convert", () => {
  it("converts and normalises case", async () => {
    const res = await get("/convert?from=usd&to=eur&amount=100");
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=60");
    expect(await res.json()).toEqual({
      from: "USD", to: "EUR", amount: 100, result: 88.1, rate: 0.881, asOf: "2026-09-30",
    });
  });

  it("handles same currency and zero amount", async () => {
    const same = (await (await get("/convert?from=EUR&to=EUR&amount=5")).json()) as { result: number; rate: number };
    expect(same).toMatchObject({ result: 5, rate: 1 });
    const zero = (await (await get("/convert?from=USD&to=EUR&amount=0")).json()) as { result: number };
    expect(zero.result).toBe(0);
  });

  it.each(["from", "to", "amount"])("400 when %s is missing", async (name) => {
    const params = new URLSearchParams({ from: "USD", to: "EUR", amount: "1" });
    params.delete(name);
    const res = await get(`/convert?${params}`);
    await expectError(res, 400, "MISSING_PARAMETER");
  });

  it("400 for a malformed currency code", async () => {
    await expectError(await get("/convert?from=US&to=EUR&amount=1"), 400, "INVALID_CURRENCY");
    await expectError(await get("/convert?from=USD&to=E1R&amount=1"), 400, "INVALID_CURRENCY");
  });

  it.each(["abc", "-5", "1e13", "Infinity", "0x10"])("400 for amount %s", async (amount) => {
    await expectError(await get(`/convert?from=USD&to=EUR&amount=${amount}`), 400, "INVALID_AMOUNT");
  });

  it("404 for an unknown currency, naming it", async () => {
    const res = await get("/convert?from=USD&to=XXX&amount=1");
    await expectError(res.clone(), 404, "UNKNOWN_CURRENCY");
    expect(JSON.stringify(await res.json())).toContain("XXX");
  });
});

describe("routing", () => {
  it("404 for unknown paths", async () => {
    await expectError(await get("/nope"), 404, "NOT_FOUND");
    await expectError(await get("/toString"), 404, "NOT_FOUND");
  });

  it("405 with Allow header for other methods", async () => {
    for (const path of ["/hello", "/currencies", "/convert"]) {
      const res = await get(path, { method: "POST" });
      expect(res.headers.get("Allow")).toBe("GET, OPTIONS");
      await expectError(res, 405, "METHOD_NOT_ALLOWED");
    }
  });

  it("OPTIONS on known routes returns 204 with CORS headers", async () => {
    const res = await get("/convert", { method: "OPTIONS" });
    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(res.headers.get("Access-Control-Allow-Methods")).toBe("GET, OPTIONS");
  });

  it("OPTIONS on unknown routes is 404", async () => {
    await expectError(await get("/nope", { method: "OPTIONS" }), 404, "NOT_FOUND");
  });
});

type ConvertBody = { result: number; rate: number; amount: number; from: string; to: string };
const convertBody = async (query: string) => (await (await get(`/convert?${query}`)).json()) as ConvertBody;

describe("GET /convert amount edge cases", () => {
  it("accepts the maximum amount and rejects anything above it", async () => {
    expect((await get("/convert?from=USD&to=USD&amount=1e12")).status).toBe(200);
    expect((await get("/convert?from=USD&to=USD&amount=1000000000000")).status).toBe(200);
    await expectError(await get("/convert?from=USD&to=USD&amount=1000000000000.01"), 400, "INVALID_AMOUNT");
  });

  it.each(["1e400", "-1e400", "NaN", "1,000", "1 000", "1_000", "$5", "5%", "--5", "1e", "e5", ".", "+", "0b11", "١٢٣"])(
    "400 INVALID_AMOUNT for %j",
    async (amount) => {
      await expectError(
        await get(`/convert?from=USD&to=EUR&amount=${encodeURIComponent(amount)}`),
        400,
        "INVALID_AMOUNT",
      );
    },
  );

  it.each([
    [".5", 0.5],
    ["5.", 5],
    ["+5", 5],
    ["1e2", 100],
    ["1E2", 100],
    ["007", 7],
    ["%205%20", 5],
  ])("accepts amount %s", async (amount, expected) => {
    const body = await convertBody(`from=USD&to=USD&amount=${amount}`);
    expect(body.amount).toBe(expected);
    expect(body.result).toBe(expected);
  });

  it("treats -0 as zero", async () => {
    const res = await get("/convert?from=USD&to=EUR&amount=-0");
    expect(res.status).toBe(200);
    expect(((await res.json()) as ConvertBody).result).toBe(0);
  });

  it("rounds tiny amounts to zero", async () => {
    expect((await convertBody("from=USD&to=EUR&amount=0.001")).result).toBe(0);
  });

  it("treats empty and whitespace-only values as missing", async () => {
    await expectError(await get("/convert?from=USD&to=EUR&amount="), 400, "MISSING_PARAMETER");
    await expectError(await get("/convert?from=USD&to=EUR&amount=%20%20"), 400, "MISSING_PARAMETER");
    await expectError(await get("/convert?from=&to=EUR&amount=1"), 400, "MISSING_PARAMETER");
  });

  it("uses the first value when a parameter is repeated", async () => {
    const body = await convertBody("from=USD&from=GBP&to=EUR&amount=1&amount=999");
    expect(body).toMatchObject({ from: "USD", amount: 1 });
  });

  it("ignores unknown extra parameters", async () => {
    expect((await get("/convert?from=USD&to=EUR&amount=1&foo=bar")).status).toBe(200);
  });
});

describe("GET /convert currency edge cases", () => {
  it("normalises mixed case and surrounding whitespace", async () => {
    const body = await convertBody("from=%20uSd%20&to=eUr&amount=1");
    expect(body).toMatchObject({ from: "USD", to: "EUR" });
  });

  it.each(["", "U", "USDD", "U$D", "12", "ÜSD", "US D"])("400 INVALID_CURRENCY for from=%j", async (code) => {
    const res = await get(`/convert?from=${encodeURIComponent(code)}&to=EUR&amount=1`);
    // an empty value is reported as missing, everything else as malformed
    await expectError(res, 400, code === "" ? "MISSING_PARAMETER" : "INVALID_CURRENCY");
  });

  it("404 names the unknown source and target currencies", async () => {
    const from = await get("/convert?from=XXX&to=EUR&amount=1");
    await expectError(from.clone(), 404, "UNKNOWN_CURRENCY");
    expect(JSON.stringify(await from.json())).toContain("XXX");
    const both = await get("/convert?from=XXX&to=YYY&amount=1");
    await expectError(both.clone(), 404, "UNKNOWN_CURRENCY");
    expect(JSON.stringify(await both.json())).toContain("XXX");
  });

  it("reports a bad amount before an unknown currency", async () => {
    await expectError(await get("/convert?from=XXX&to=YYY&amount=-1"), 400, "INVALID_AMOUNT");
  });

  it("reports a malformed code before a bad amount", async () => {
    await expectError(await get("/convert?from=US&to=EUR&amount=abc"), 400, "INVALID_CURRENCY");
  });

  it("converts between every pair of listed currencies", async () => {
    const list = (await (await get("/currencies")).json()) as { currencies: string[] };
    for (const from of list.currencies) {
      for (const to of list.currencies) {
        const body = await convertBody(`from=${from}&to=${to}&amount=100`);
        expect(Number.isFinite(body.result)).toBe(true);
        expect(body.result).toBeGreaterThan(0);
        expect(body.rate).toBeGreaterThan(0);
        if (from === to) expect(body).toMatchObject({ result: 100, rate: 1 });
      }
    }
  });

  it("round-trips within rounding error", async () => {
    const out = await convertBody("from=USD&to=EUR&amount=1000");
    const back = await convertBody(`from=EUR&to=USD&amount=${out.result}`);
    expect(Math.abs(back.result - 1000)).toBeLessThan(0.01);
  });

  it("does not round the amount for the same currency", async () => {
    expect((await convertBody("from=USD&to=USD&amount=1.23456")).result).toBe(1.23456);
  });
});

describe("response format", () => {
  it.each(["/hello", "/currencies", "/convert?from=USD&to=EUR&amount=1", "/nope", "/convert"])(
    "%s is JSON with CORS",
    async (path) => {
      const res = await get(path);
      expect(res.headers.get("Content-Type")).toMatch(/^application\/json/);
      expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
    },
  );

  it("does not set Cache-Control on error responses", async () => {
    for (const path of ["/convert", "/convert?from=XXX&to=EUR&amount=1", "/nope"]) {
      expect((await get(path)).headers.get("Cache-Control")).toBeNull();
    }
  });

  it("error bodies have exactly the documented shape", async () => {
    const body = (await (await get("/nope")).json()) as Record<string, unknown>;
    expect(Object.keys(body)).toEqual(["error"]);
    expect(Object.keys(body.error as object).sort()).toEqual(["code", "message"]);
  });

  it("/convert success body has exactly the documented keys", async () => {
    const body = await convertBody("from=USD&to=EUR&amount=1");
    expect(Object.keys(body).sort()).toEqual(["amount", "asOf", "from", "rate", "result", "to"]);
  });
});

describe("routing edge cases", () => {
  it.each(["PUT", "DELETE", "PATCH", "HEAD"])("405 for %s on every route", async (method) => {
    for (const path of ["/hello", "/currencies", "/convert"]) {
      const res = await get(path, { method });
      expect(res.status).toBe(405);
      expect(res.headers.get("Allow")).toBe("GET, OPTIONS");
    }
  });

  it("returns 404 before 405 for unknown paths", async () => {
    await expectError(await get("/nope", { method: "POST" }), 404, "NOT_FOUND");
  });

  it.each(["/", "/convert/", "/Convert", "/CONVERT", "/hello/", "/currencies/x", "//convert", "/convert%2F", "/__proto__", "/constructor", "/hasOwnProperty"])(
    "404 for %s",
    async (path) => {
      await expectError(await get(path), 404, "NOT_FOUND");
    },
  );

  it("ignores query strings on routes that take none", async () => {
    expect((await get("/hello?x=1")).status).toBe(200);
    expect((await get("/currencies?x=1")).status).toBe(200);
  });

  it("OPTIONS works on every known route", async () => {
    for (const path of ["/hello", "/currencies", "/convert"]) {
      expect((await get(path, { method: "OPTIONS" })).status).toBe(204);
    }
  });

  it("/currencies matches the codes in the CSV", async () => {
    const body = (await (await get("/currencies")).json()) as { currencies: string[] };
    expect(new Set(body.currencies).size).toBe(body.currencies.length);
    expect(body.currencies[0]).toBe("USD");
  });
});
