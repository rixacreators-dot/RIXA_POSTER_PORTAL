/**
 * Local development/test database with zero install: PostgreSQL compiled to
 * WebAssembly (PGlite) exposed on a TCP port speaking the normal wire protocol.
 *   node scripts/dev-db.mjs [port] [dataDir]
 * DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5433/postgres
 * PGlite is single-connection: also set DATABASE_POOL_MAX=1 for the app.
 * Not for production — use a real PostgreSQL server there.
 */
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const port = Number(process.argv[2] ?? 5433);
const dataDir = process.argv[3] ?? "./.pgdata";
const db = await PGlite.create(dataDir === "memory" ? undefined : dataDir);
const server = new PGLiteSocketServer({ db, port, host: "127.0.0.1", maxConnections: 4 });
await server.start();
console.log(`PGlite listening on postgres://postgres:postgres@127.0.0.1:${port}/postgres (data: ${dataDir})`);
console.log("One query engine shared by all connections: set DATABASE_POOL_MAX=1 in .env.local while using this database.");
const stop = async () => { await server.stop(); await db.close(); process.exit(0); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
