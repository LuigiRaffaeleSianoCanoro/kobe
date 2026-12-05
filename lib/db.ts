import postgres from "postgres";
import { assertDatabasePasswordNotDefault, databaseUrlWithSsl, parseDatabaseUrl } from "@/lib/env-security";

assertDatabasePasswordNotDefault(process.env.DATABASE_URL);

// Standard Postgres wire protocol, so it works against Neon or any self-hosted Postgres.
// Without a usable DATABASE_URL the app still runs, keeping season stats in memory only.
function connectionUrl() {
  const url = parseDatabaseUrl(process.env.DATABASE_URL ?? "");
  if (!url) {
    if (process.env.DATABASE_URL?.trim()) {
      console.error("[kobe] DATABASE_URL is not a postgresql:// URL. Running without a database.");
    }
    return null;
  }
  return databaseUrlWithSsl(url);
}

const url = connectionUrl();

export const sql = url ? postgres(url, { max: 5, prepare: false }) : null;
