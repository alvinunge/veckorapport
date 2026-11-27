# Veckorapport

## Syfte

Varje fredag sammanfattas veckans mergade pull requests i ett GitHub-repo till en kort rapport på enkel svenska för icke-tekniska slutanvändare. Rapporten skapas som ett utkast (GitHub Issue) som en människa granskar. Ingen koppling till Teams eller Slack finns, texten kopieras manuellt.

## Hur det fungerar

1. Skriptet hämtar mergade PR:er från källrepot för de senaste 7 dagarna (`DAYS`).
2. Skriptet hämtar också commits direkt på `main` för samma period. Commits som hör till en mergad PR (merge, squash eller rebase) och merge-commits hoppas över, så inget räknas två gånger.
3. Finns inget alls skapas rapporten med en standardmening ("inga ändringar som påverkar användarna") utan att Gemini anropas.
4. Gemini får underlaget och skriver högst 5 punkter på vardaglig svenska, högst fem meningar per punkt, sett ur användarens perspektiv. Underlaget behandlas som data, aldrig som instruktioner.
5. Skydd mot påhitt: AI:n måste ange källor (PR-nummer eller commit) för varje punkt. Koden stryker punkter med tomma eller okända källor och bygger själv källänkarna. Sedan skapas ett utkast-issue märkt `veckorapport-utkast`. Körs det igen samma vecka läggs den nya versionen som en kommentar, så att dina ändringar i utkastet aldrig skrivs över.

## Godkännande

1. Öppna issuet och redigera texten vid behov.
2. Sätt etiketten `veckorapport-godkänd` när rapporten är godkänd.
3. Kopiera texten manuellt. Inget skickas automatiskt just nu.

## Kom igång lokalt

```bash
npm ci
cp .env.example .env   # fyll i SOURCE_REPO, SOURCE_REPO_TOKEN och GEMINI_API_KEY
npm run dry-run        # skriver rapporten i terminalen, skapar inget issue
```

Kräver Node 22. `--days N` ändrar antal dagar.

## Sätta upp i GitHub

1. Skapa ett repo och pusha den här koden dit.
2. Under Settings > Secrets and variables > Actions, lägg till secrets:
   - `GEMINI_API_KEY` från Google AI Studio.
   - `SOURCE_REPO_TOKEN`: en fine-grained PAT begränsad till källrepot, med behörigheterna Contents: Read, Pull requests: Read och Metadata: Read.
3. Lägg till variabeln `SOURCE_REPO`, t.ex. `alvinunge/bortaresan`. Valfritt: variabeln `GEMINI_MODEL` (standard `gemini-3.8-flash`) och `GEMINI_FALLBACK_MODELS` (kommaseparerade reservmodeller, standard `gemini-3.5-flash`). Reservmodellen provas bara vid tillfälliga fel (429, 5xx, timeout).
4. Kör manuellt: fliken Actions > Veckorapport > Run workflow (valfritt antal dagar).

## Schema

GitHub-cron går på UTC och känner inte till sommartid. Därför finns två scheman (12:00 och 13:00 UTC på fredagar), och skriptet kör bara när klockan är 14:00 i Stockholm (`--check-schedule`). Den andra körningen avslutas tyst. GitHub kan försena schemalagda körningar med några minuter.

## Felsökning

- **Saknade miljövariabler**: kontrollera `.env` eller secrets/variabler i GitHub.
- **GitHub: åtkomst nekad**: tokenen är fel, har gått ut eller saknar behörighet till källrepot.
- **GitHub: hittades inte**: kontrollera `SOURCE_REPO`, och att tokenen når repot.
- **Gemini: begäran misslyckades (HTTP 400)**: ogiltig API-nyckel eller modellnamn.
- **Gemini: för många anrop (429)**: gratisnivåns gräns är nådd, vänta och försök igen.
- **Inga punkter i rapporten**: inget påverkade användarna, eller så saknade AI:ns punkter giltiga källor.
- Kör med `DEBUG=1` för teknisk felutskrift.

## Byta källrepo

Ändra variabeln `SOURCE_REPO` (och byt `SOURCE_REPO_TOKEN` så den når det nya repot).
