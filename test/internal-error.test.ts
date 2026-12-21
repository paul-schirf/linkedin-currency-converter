import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/rates", () => ({
  getRates: () => {
    throw new Error("secret internal detail at C:\\private\\path");
  },
}));

import worker from "../src/index";

const get = (path: string, init?: RequestInit) =>
  worker.fetch(new Request(`http://example.com${path}`, init));

afterEach(() => vi.restoreAllMocks());

describe("unexpected failures", () => {
  it.each(["/currencies", "/convert?from=USD&to=EUR&amount=1"])(
    "500 INTERNAL_ERROR on %s without leaking details",
    async (path) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const res = await get(path);
      expect(res.status).toBe(500);
      expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
      expect(res.headers.get("Content-Type")).toMatch(/^application\/json/);
      expect(res.headers.get("Cache-Control")).toBeNull();
      const text = await res.text();
      expect(JSON.parse(text)).toEqual({
        error: { code: "INTERNAL_ERROR", message: "Internal server error." },
      });
      expect(text).not.toMatch(/secret|private|Error:|at /);
    },
  );

  it("does not log request data, only the error", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    await get("/convert?from=USD&to=EUR&amount=123456");
    expect(JSON.stringify(spy.mock.calls)).not.toContain("123456");
  });

  it("keeps routes that need no rates working", async () => {
    expect((await get("/hello")).status).toBe(200);
    expect((await get("/currencies", { method: "OPTIONS" })).status).toBe(204);
  });

  it("still validates input before touching the rates", async () => {
    const res = await get("/convert?from=USD&to=EUR&amount=abc");
    expect(res.status).toBe(400);
  });

  it("still returns 404 and 405 without touching the rates", async () => {
    expect((await get("/nope")).status).toBe(404);
    expect((await get("/currencies", { method: "POST" })).status).toBe(405);
  });
});
