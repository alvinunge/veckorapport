import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, fetchJson } from "../src/http.js";

const json = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });

afterEach(() => vi.unstubAllGlobals());

describe("fetchJson", () => {
  it("retries on 500 and then succeeds", async () => {
    const mock = vi.fn().mockResolvedValueOnce(json(500)).mockResolvedValueOnce(json(200, { ok: true }));
    vi.stubGlobal("fetch", mock);
    await expect(fetchJson("https://x.test", {}, { service: "GitHub", retryDelayMs: 1 })).resolves.toEqual({ ok: true });
    expect(mock).toHaveBeenCalledTimes(2);
  });

  it("does not retry on 401 and never leaks the token", async () => {
    const mock = vi.fn().mockResolvedValue(json(401));
    vi.stubGlobal("fetch", mock);
    const err = (await fetchJson("https://x.test", { headers: { Authorization: "Bearer SECRET123" } }, { service: "GitHub", retryDelayMs: 1 }).catch((e) => e)) as ApiError;
    expect(err).toBeInstanceOf(ApiError);
    expect(err.service).toBe("GitHub");
    expect(err.status).toBe(401);
    expect(err.message).toContain("kontrollera token och behörigheter");
    expect(err.message).not.toContain("SECRET123");
    expect(mock).toHaveBeenCalledTimes(1);
  });

  it("gives up after 3 attempts", async () => {
    const mock = vi.fn().mockResolvedValue(json(503));
    vi.stubGlobal("fetch", mock);
    await expect(fetchJson("https://x.test", {}, { service: "Gemini", retryDelayMs: 1 })).rejects.toThrow("HTTP 503");
    expect(mock).toHaveBeenCalledTimes(3);
  });

  it("reports invalid JSON on 200 as a non-retried response error", async () => {
    const mock = vi.fn().mockResolvedValue(new Response("<html>", { status: 200 }));
    vi.stubGlobal("fetch", mock);
    await expect(fetchJson("https://x.test", {}, { service: "GitHub", retryDelayMs: 1 })).rejects.toThrow("inte giltig JSON");
    expect(mock).toHaveBeenCalledTimes(1);
  });
});
