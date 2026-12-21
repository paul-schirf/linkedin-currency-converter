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
