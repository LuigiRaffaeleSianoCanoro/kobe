/** Shared production checks so Docker and `next start` fail fast with a clear message. */

const LOCAL_DB_HOSTS = new Set(["localhost", "127.0.0.1", "db", "::1"]);

export function parseDatabaseUrl(raw: string): URL | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    return new URL(trimmed.replace(/^psql\s+/, "").replace(/^['"]|['"]$/g, ""));
  } catch {
    return null;
  }
}

/** Refuse the known public default Postgres password in production. */
export function assertDatabasePasswordNotDefault(raw: string | undefined): void {
  if (process.env.NODE_ENV !== "production") return;
  const url = raw ? parseDatabaseUrl(raw) : null;
  if (!url?.password) return;
  if (url.password === "kobe") {
    throw new Error(
      "[kobe] Refusing to start: DATABASE_URL uses the default database password. Set POSTGRES_PASSWORD to a strong secret before `docker compose up` (see README).",
    );
  }
}

/** Managed Postgres expects TLS; internal compose hostname `db` does not. */
export function databaseUrlWithSsl(url: URL): string {
  const copy = new URL(url.toString());
  copy.searchParams.delete("channel_binding");
  if (!LOCAL_DB_HOSTS.has(copy.hostname) && !copy.searchParams.has("sslmode") && !copy.searchParams.get("ssl")) {
    copy.searchParams.set("sslmode", "require");
  }
  return copy.toString();
}

export function hostFromHeader(host: string | null | undefined): string {
  if (!host) return "";
  return host.split(":")[0]?.toLowerCase() ?? "";
}

export function isLocalHost(host: string | null | undefined): boolean {
  const h = hostFromHeader(host);
  return h === "localhost" || h === "127.0.0.1" || h === "[::1]" || h === "::1";
}

/** True when the request reached the app over HTTPS (directly or via a TLS-terminating proxy). */
export function requestIsSecure(options: {
  forwardedProto?: string | null;
  urlProtocol?: string;
}): boolean {
  const forwarded = options.forwardedProto?.split(",")[0]?.trim().toLowerCase();
  if (forwarded === "https") return true;
  return options.urlProtocol === "https:";
}

/**
 * In production with password auth, Basic credentials must not cross the public internet on plain HTTP.
 * Loopback and HTTPS (or an explicit opt-in) are allowed.
 */
export function refusePlainHttpPasswordAuth(options: {
  host?: string | null;
  forwardedProto?: string | null;
  urlProtocol?: string;
}): { status: 403; body: string } | null {
  if (process.env.NODE_ENV !== "production") return null;
  if (process.env.KOBE_ALLOW_HTTP === "1") return null;
  if (requestIsSecure(options)) return null;
  if (isLocalHost(options.host)) return null;
  return {
    status: 403,
    body:
      "KOBE_PASSWORD over plain HTTP is disabled. Terminate TLS in front of Kobe (Caddy, nginx, Traefik) or bind to localhost only. To override, set KOBE_ALLOW_HTTP=1 (not recommended on a public host).",
  };
}

export function validateProductionEnv(): void {
  assertDatabasePasswordNotDefault(process.env.DATABASE_URL);
}