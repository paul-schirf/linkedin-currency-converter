import { describe, expect, it, vi } from "vitest";

vi.mock("../src/rates", () => ({
  getRates: () => {
    throw new Error("secret internal detail");
  },
}));

import worker from "../src/index";

describe("unexpected failures", () => {
  it("500 INTERNAL_ERROR without leaking details", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await worker.fetch(new Request("http://example.com/currencies"));
    expect(res.status).toBe(500);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
    const text = await res.text();
    expect(JSON.parse(text).error.code).toBe("INTERNAL_ERROR");
    expect(text).not.toContain("secret");
  });
});
