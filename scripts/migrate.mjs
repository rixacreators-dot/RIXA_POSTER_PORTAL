/**
 * Applies db/migrations/*.sql in order, once each, inside a transaction per file.
 *   DATABASE_URL=postgres://... node scripts/migrate.mjs [--seed]
 * --seed also runs db/seed.sql (idempotent) afterwards.
 */
import { readdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
for (const f of [".env.local", ".env"]) {
  const p = path.join(root, f);
  if (!process.env.DATABASE_URL && existsSync(p)) process.loadEnvFile(p);
}
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set (environment, .env.local or .env).");
  process.exit(1);
}

const sql = postgres(url, { max: 1, onnotice: () => {}, ssl: process.env.DATABASE_SSL === "require" ? "require" : undefined });
try {
  await sql`create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())`;
  const done = new Set((await sql`select name from schema_migrations`).map((r) => r.name));
  const dir = path.join(root, "db", "migrations");
  const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  for (const file of files) {
    if (done.has(file)) continue;
    process.stdout.write(`applying ${file} … `);
    await sql.begin(async (tx) => {
      await tx.unsafe(readFileSync(path.join(dir, file), "utf8"));
      await tx`insert into schema_migrations (name) values (${file})`;
    });
    console.log("done");
  }
  if (process.argv.includes("--seed")) {
    process.stdout.write("seeding … ");
    await sql.unsafe(readFileSync(path.join(root, "db", "seed.sql"), "utf8"));
    console.log("done");
  }
  console.log("database is up to date");
} catch (err) {
  console.error("\nmigration failed:", err.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
