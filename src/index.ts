import { loadConfig } from "./config.js";
import { type Item, summarize } from "./gemini.js";
import { fetchCommits, fetchMergedPRs, upsertDraftIssue, withoutPRCommits } from "./github.js";
import { type Source, isStockholmHour, renderReport, reportTitle } from "./report.js";

/** Runs the weekly report flow: fetch changes, summarize, then print or create the draft issue. */
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.includes("--check-schedule") && !isStockholmHour(new Date(), 14)) {
    console.log("Klockan är inte 14:00 i Stockholm, hoppar över körningen.");
    return;
  }
  const dryRun = args.includes("--dry-run");
  const i = args.indexOf("--days");
  const cfg = loadConfig({ dryRun, days: i >= 0 ? Number(args[i + 1] || NaN) : undefined });

  const now = new Date();
  const since = new Date(now.getTime() - cfg.days * 86_400_000);
  console.log(`Hämtar ändringar i ${cfg.sourceRepo} sedan ${since.toISOString().slice(0, 10)}...`);

  const items: Item[] = [];
  const sources = new Map<string, Source>();
  const prs = await fetchMergedPRs(cfg.sourceRepo, cfg.sourceToken, since);
  for (const p of prs) {
    items.push({ id: String(p.number), title: p.title, body: p.body });
    sources.set(String(p.number), { label: `#${p.number}`, url: p.url });
  }
  const commits = await withoutPRCommits(cfg.sourceRepo, cfg.sourceToken, await fetchCommits(cfg.sourceRepo, cfg.sourceToken, since));
  for (const c of commits) {
    const id = c.sha.slice(0, 7);
    items.push({ id, title: c.message });
    sources.set(id, { label: id, url: c.url });
  }
  console.log(`Hittade ${prs.length} pull requests och ${commits.length} commits direkt på main.`);

  const summary = items.length ? await summarize(items, cfg) : { punkter: [] };
  const report = renderReport(summary, sources);

  if (dryRun) {
    console.log(`\n${reportTitle(now)}\n\n${report}`);
    return;
  }
  console.log(`Utkastet är klart: ${await upsertDraftIssue(cfg.targetRepo, cfg.githubToken, reportTitle(now), report)}`);
}

main().catch((e) => {
  console.error(`Fel: ${e instanceof Error ? e.message : String(e)}`);
  if (process.env.DEBUG === "1") console.error(e);
  process.exitCode = 1;
});
