import { afterEach, describe, expect, it, vi } from "vitest";
import { loadConfig } from "../src/config.js";

/** Sets the minimum valid env for a dry run. */
function setEnv(repo = "o/r") {
  vi.stubEnv("SOURCE_REPO", repo);
  vi.stubEnv("SOURCE_REPO_TOKEN", "t");
  vi.stubEnv("GEMINI_API_KEY", "k");
  vi.stubEnv("DAYS", "");
}

afterEach(() => vi.unstubAllEnvs());

describe("loadConfig", () => {
  it("rejects a missing or non-numeric --days with a clear Swedish error", () => {
    setEnv();
    expect(() => loadConfig({ dryRun: true, days: NaN })).toThrow("måste vara ett heltal");
    expect(() => loadConfig({ dryRun: true, days: 0 })).toThrow("måste vara ett heltal");
    expect(loadConfig({ dryRun: true, days: 3 }).days).toBe(3);
  });

  it("defaults the fallback model and dedupes", () => {
    setEnv();
    vi.stubEnv("GEMINI_MODEL", "");
    vi.stubEnv("GEMINI_FALLBACK_MODELS", "");
    expect(loadConfig({ dryRun: true }).geminiModels).toEqual(["gemini-3.8-flash", "gemini-3.5-flash"]);
    vi.stubEnv("GEMINI_MODEL", "m1");
    vi.stubEnv("GEMINI_FALLBACK_MODELS", "m1, m2 ,m2");
    expect(loadConfig({ dryRun: true }).geminiModels).toEqual(["m1", "m2"]);
  });

  it("rejects path-traversal and malformed repo names", () => {
    for (const bad of ["../..", "o/..", "o/r/x", "o r/x"]) {
      setEnv(bad);
      expect(() => loadConfig({ dryRun: true })).toThrow("ägare/namn");
    }
  });
});
