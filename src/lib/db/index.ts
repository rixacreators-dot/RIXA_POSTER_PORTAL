import "server-only";
import postgres, { type Sql } from "postgres";
import { serverEnv } from "@/lib/env";

export type { Sql };
/** Anything that runs queries: the pool or a transaction (sql.begin callback). */
export type Queryable = postgres.ISql;

/** One pool per server process (kept across dev hot reloads). */
const globalForDb = globalThis as unknown as { __campusCanvasSql?: Sql };

export function db(): Sql {
  if (globalForDb.__campusCanvasSql) return globalForDb.__campusCanvasSql;
  const env = serverEnv();
  if (!env.databaseUrl) throw new Error("DATABASE_URL is not configured.");
  const sql = postgres(env.databaseUrl, {
    max: env.databasePoolMax,
    idle_timeout: 30,
    connect_timeout: 15,
    ssl: env.databaseSsl === "require" ? "require" : env.databaseSsl === "disable" ? false : undefined,
    // Poolers in transaction mode (e.g. PgBouncer, Supavisor, Neon pooled URLs) need this.
    prepare: process.env.DATABASE_PREPARE !== "false",
    onnotice: () => {},
    transform: { undefined: null },
    // int8 (counts, byte sizes) as JS numbers: values here stay far below 2^53.
    types: { int8: { to: 20, from: [20], serialize: (x: number) => String(x), parse: (x: string) => Number(x) } },
  });
  globalForDb.__campusCanvasSql = sql;
  return sql;
}

/** Postgres error codes the API translates into user-facing responses. */
export function pgCode(err: unknown): string | undefined {
  return typeof err === "object" && err !== null && "code" in err && typeof (err as { code: unknown }).code === "string" ? (err as { code: string }).code : undefined;
}
