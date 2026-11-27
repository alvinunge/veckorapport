import type { Summary } from "./gemini.js";

export interface Source {
  label: string;
  url: string;
}

const INTRO = "Det här är nytt i appen den här veckan:";
const NO_CHANGES = "Den här veckan har inga ändringar gjorts som påverkar användarna.";

/** Returns the ISO 8601 week number and week-year of a date (UTC). */
export function isoWeek(date: Date): { week: number; year: number } {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const year = d.getUTCFullYear();
  const week = Math.ceil(((d.getTime() - Date.UTC(year, 0, 1)) / 86_400_000 + 1) / 7);
  return { week, year };
}

/** Builds the issue title, e.g. "Veckorapport v.48 2026". */
export function reportTitle(date: Date): string {
  const { week, year } = isoWeek(date);
  return `Veckorapport v.${week} ${year}`;
}

/** True if the local time in Europe/Stockholm has the given hour (0-23). */
export function isStockholmHour(date: Date, hour: number): boolean {
  const h = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Stockholm", hour: "2-digit", hourCycle: "h23" }).format(date);
  return Number(h) === hour;
}

/** Neutralizes model text: one line, no HTML/links/images, no live @mentions, #refs or autolinks, no leading Markdown structure. */
export function sanitizeText(text: string): string {
  return text
    .replace(/\s+/g, " ")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[<>[\]]/g, "")
    .replace(/\b(https?|ftp):\/\//gi, "$1\u200d://")
    .replace(/\bwww\./gi, "www\u200d.")
    .replace(/([@#])(?=\w)/g, "$1\u200d")
    .replace(/^[#>\-*+|\s]+/, "")
    .trim();
}

/** Renders the Markdown report; source links are built from code-known data, never from model output. */
export function renderReport(summary: Summary, sources: Map<string, Source>): string {
  const parts: string[] = [];
  if (summary.punkter.length === 0) {
    parts.push(NO_CHANGES);
  } else {
    parts.push(INTRO);
    parts.push(
      summary.punkter
        .map((p) => {
          const links = [...new Set(p.kallor)].map((id) => sources.get(id)).map((s) => `[${s!.label}](${s!.url})`);
          return `- ${sanitizeText(p.text)} (${links.join(", ")})`;
        })
        .join("\n"),
    );
  }
  parts.push(
    `---\n**Intern information (kopiera inte med nedanstående)**\n\nRedigera texten ovan vid behov. När rapporten är godkänd, sätt etiketten \`veckorapport-godkänd\` på det här ärendet och kopiera sedan texten manuellt.`,
  );
  return parts.join("\n\n") + "\n";
}
