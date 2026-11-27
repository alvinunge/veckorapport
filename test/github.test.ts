import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchMergedPRs, upsertDraftIssue, withoutPRCommits } from "../src/github.js";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

afterEach(() => vi.unstubAllGlobals());

describe("fetchMergedPRs", () => {
  it("maps fields and truncates the body", async () => {
    const item = { number: 7, title: "Ny funktion", body: "x".repeat(2000), labels: [{ name: "feature" }], html_url: "https://github.com/o/r/pull/7" };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ items: [item] })));
    const [pr] = await fetchMergedPRs("o/r", "tok", new Date("2026-11-20T00:00:00Z"));
    expect(pr).toMatchObject({ number: 7, title: "Ny funktion", labels: ["feature"], url: item.html_url });
    expect(pr?.body).toHaveLength(1500);
  });
});

describe("withoutPRCommits", () => {
  it("drops commits with a merged PR but keeps those with none or only unmerged PRs", async () => {
    const pulls: Record<string, unknown[]> = { a: [{ merged_at: "2026-11-20T00:00:00Z" }], b: [], c: [{ merged_at: null }] };
    vi.stubGlobal("fetch", vi.fn(async (url: string) => json(pulls[/commits\/(\w+)\/pulls/.exec(url)![1]!])));
    const commits = ["a", "b", "c"].map((sha) => ({ sha, message: sha, url: "u" }));
    expect((await withoutPRCommits("o/r", "tok", commits)).map((c) => c.sha)).toEqual(["b", "c"]);
  });
});

describe("upsertDraftIssue", () => {
  /** Mocks fetch: label exists, issue list returns `issues`, other calls echo an issue URL. */
  function mockFetch(issues: unknown[]) {
    const mock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes("/labels/")) return json({});
      if (url.includes("/issues?") ) return json(issues);
      return json({ html_url: `https://github.com/o/r/issues/${init?.method}` });
    });
    vi.stubGlobal("fetch", mock);
    return mock;
  }

  it("comments on an existing issue instead of overwriting human edits", async () => {
    const mock = mockFetch([{ number: 3, title: "Veckorapport v.48 2026", html_url: "u" }]);
    await upsertDraftIssue("o/r", "tok", "Veckorapport v.48 2026", "ny text");
    expect(mock.mock.calls.some(([u, i]) => String(u).endsWith("/issues/3/comments") && i?.method === "POST")).toBe(true);
    expect(mock.mock.calls.some(([, i]) => i?.method === "PATCH")).toBe(false);
  });

  it("POSTs a new issue when none matches", async () => {
    mockFetch([{ number: 3, title: "Annan titel", html_url: "u" }]);
    expect(await upsertDraftIssue("o/r", "tok", "Veckorapport v.48 2026", "text")).toContain("POST");
  });
});
