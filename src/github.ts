import { ApiError, fetchJson } from "./http.js";

export interface PullRequest {
  number: number;
  title: string;
  body: string;
  labels: string[];
  url: string;
}

export interface Commit {
  sha: string;
  message: string;
  url: string;
}

const LABEL = "veckorapport-utkast";

/** Calls the GitHub REST API with the standard headers and an optional JSON body. */
function gh<T>(path: string, token: string, method = "GET", body?: unknown): Promise<T> {
  return fetchJson<T>(
    `https://api.github.com${path}`,
    {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "veckorapport",
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    },
    { service: "GitHub" },
  );
}

/** Collects up to 10 pages (100 per page) from a list endpoint; `path` must already contain a query string. */
async function paged<R, T>(path: string, token: string, pick: (json: R) => T[]): Promise<T[]> {
  const out: T[] = [];
  for (let page = 1; page <= 10; page++) {
    const items = pick(await gh<R>(`${path}&page=${page}`, token));
    out.push(...items);
    if (items.length < 100) break;
  }
  return out;
}

/** Fetches pull requests merged since the given date via the Search API. */
export async function fetchMergedPRs(repo: string, token: string, since: Date): Promise<PullRequest[]> {
  const q = encodeURIComponent(`repo:${repo} is:pr is:merged merged:>=${since.toISOString().slice(0, 10)}`);
  type Item = { number: number; title: string; body: string | null; labels: { name: string }[]; html_url: string };
  const items = await paged<{ items: Item[] }, Item>(`/search/issues?q=${q}&per_page=100`, token, (j) => j.items);
  return items.map((i) => ({
    number: i.number,
    title: i.title,
    body: (i.body ?? "").slice(0, 1500),
    labels: i.labels.map((l) => l.name),
    url: i.html_url,
  }));
}

/** Fetches commits on main since the given time (full shas), skipping merge commits. */
export async function fetchCommits(repo: string, token: string, since: Date): Promise<Commit[]> {
  type Item = { sha: string; html_url: string; commit: { message: string } };
  const items = await paged<Item[], Item>(
    `/repos/${repo}/commits?sha=main&since=${encodeURIComponent(since.toISOString())}&per_page=100`,
    token,
    (j) => j,
  );
  return items
    .map((i) => ({ sha: i.sha, message: i.commit.message.split("\n")[0] ?? "", url: i.html_url }))
    .filter((c) => !/^Merge (pull request|branch)/.test(c.message));
}

/** Removes commits that belong to a merged pull request (merge, squash or rebase), so nothing is counted twice. */
export async function withoutPRCommits(repo: string, token: string, commits: Commit[]): Promise<Commit[]> {
  const inPR: boolean[] = [];
  for (let i = 0; i < commits.length; i += 10) {
    const batch = commits.slice(i, i + 10);
    inPR.push(
      ...(await Promise.all(
        batch.map(async (c) => (await gh<{ merged_at: string | null }[]>(`/repos/${repo}/commits/${c.sha}/pulls`, token)).some((p) => p.merged_at)),
      )),
    );
  }
  return commits.filter((_, i) => !inPR[i]);
}

/** Creates the week's draft issue, or adds the new version as a comment so human edits are never overwritten; returns its URL. */
export async function upsertDraftIssue(repo: string, token: string, title: string, body: string): Promise<string> {
  try {
    await gh(`/repos/${repo}/labels/${LABEL}`, token);
  } catch (e) {
    if (!(e instanceof ApiError && e.status === 404)) throw e;
    await gh(`/repos/${repo}/labels`, token, "POST", { name: LABEL, color: "fbca04", description: "Utkast till veckorapport" });
  }
  type Issue = { title: string; html_url: string; number: number; pull_request?: unknown };
  const open = await gh<Issue[]>(`/repos/${repo}/issues?labels=${LABEL}&state=open&per_page=100`, token);
  const existing = open.find((i) => i.title === title && !i.pull_request);
  if (existing) {
    const comment = `Ny version av utkastet (ersätter inte texten ovan):\n\n${body}`;
    return (await gh<{ html_url: string }>(`/repos/${repo}/issues/${existing.number}/comments`, token, "POST", { body: comment })).html_url;
  }
  return (await gh<Issue>(`/repos/${repo}/issues`, token, "POST", { title, body, labels: [LABEL] })).html_url;
}
