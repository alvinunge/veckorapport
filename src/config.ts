export interface Config {
  sourceRepo: string;
  sourceToken: string;
  geminiApiKey: string;
  geminiModels: string[];
  targetRepo: string;
  githubToken: string;
  days: number;
}

/** Reads and validates env vars (loading .env if present); throws a Swedish error listing what is missing. */
export function loadConfig(opts: { dryRun: boolean; days?: number }): Config {
  try {
    process.loadEnvFile();
  } catch {
    // Ingen .env-fil, använd miljövariablerna som de är.
  }
  const get = (k: string) => process.env[k]?.trim() || undefined;
  const need = opts.dryRun ? [] : ["TARGET_REPO", "GITHUB_TOKEN"];
  const missing = ["SOURCE_REPO", "SOURCE_REPO_TOKEN", "GEMINI_API_KEY", ...need].filter((k) => !get(k));
  if (missing.length) throw new Error(`Saknade miljövariabler: ${missing.join(", ")}. Se .env.example.`);

  const repoRe = /^[\w.-]+\/[\w.-]+$/;
  for (const k of ["SOURCE_REPO", "TARGET_REPO"]) {
    const v = get(k);
    if (v && (!repoRe.test(v) || v.split("/").some((part) => /^\.+$/.test(part)))) throw new Error(`${k} måste ha formatet "ägare/namn", fick "${v}".`);
  }

  const days = opts.days ?? Number(get("DAYS") ?? 7);
  if (!Number.isInteger(days) || days < 1 || days > 365) throw new Error("Antal dagar (--days eller DAYS) måste vara ett heltal mellan 1 och 365.");

  return {
    sourceRepo: get("SOURCE_REPO")!,
    sourceToken: get("SOURCE_REPO_TOKEN")!,
    geminiApiKey: get("GEMINI_API_KEY")!,
    geminiModels: [...new Set([get("GEMINI_MODEL") ?? "gemini-3.8-flash", ...(get("GEMINI_FALLBACK_MODELS") ?? "gemini-3.5-flash").split(",").map((m) => m.trim()).filter(Boolean)])],
    targetRepo: get("TARGET_REPO") ?? "",
    githubToken: get("GITHUB_TOKEN") ?? "",
    days,
  };
}
