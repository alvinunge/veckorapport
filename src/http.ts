/** Error from an external API; the message is Swedish and never contains secrets. */
export class ApiError extends Error {
  constructor(
    readonly service: string,
    readonly status: number | undefined,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

interface Options {
  service: string;
  retryDelayMs?: number;
  timeoutMs?: number;
}

/** Maps an HTTP status to a Swedish error message (no URL or headers included). */
function statusMessage(service: string, status: number): string {
  if (status === 401 || status === 403) return `${service}: åtkomst nekad (HTTP ${status}), kontrollera token och behörigheter.`;
  if (status === 404) return `${service}: hittades inte (HTTP 404), kontrollera repo-namn eller modellnamn.`;
  if (status === 429) return `${service}: för många anrop (HTTP 429), försök igen senare.`;
  if (status === 503) return `${service}: tjänsten är tillfälligt överbelastad (HTTP 503), försök igen senare.`;
  return `${service}: begäran misslyckades (HTTP ${status}).`;
}

/** Fetches JSON with a timeout (default 15 s) and up to 3 attempts (backoff on network errors, 429 and 5xx). */
export async function fetchJson<T>(url: string, init: RequestInit, { service, retryDelayMs = 500, timeoutMs = 15_000 }: Options): Promise<T> {
  let last!: ApiError;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, retryDelayMs * 2 ** (attempt - 1)));
    try {
      const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
      if (res.ok) {
        try {
          return (await res.json()) as T;
        } catch (e) {
          if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) throw e;
          throw (last = new ApiError(service, res.status, `${service}: svaret var inte giltig JSON.`));
        }
      }
      last = new ApiError(service, res.status, statusMessage(service, res.status));
      if (res.status !== 429 && res.status < 500) throw last;
    } catch (e) {
      if (e === last) throw e;
      const timeout = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
      last = new ApiError(
        service,
        undefined,
        timeout ? `${service}: svarade inte inom ${timeoutMs / 1000} s.` : `${service}: kunde inte nå tjänsten, kontrollera nätverket.`,
      );
    }
  }
  throw last;
}
