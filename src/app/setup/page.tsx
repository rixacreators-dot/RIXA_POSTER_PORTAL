import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { isDatabaseConfigured, isR2Configured } from "@/lib/env";
import { Brand } from "@/components/shell/brand";

export const metadata = { title: "Setup" };

const STEPS: { title: string; body: React.ReactNode }[] = [
  {
    title: "Create a PostgreSQL database",
    body: <>Any PostgreSQL 13 or newer works: your own server, or a hosted one such as Neon, Railway or Amazon RDS. For a quick local try-out without installing Postgres, run <code>npm run db:dev</code> (an embedded Postgres on port 5433).</>,
  },
  {
    title: "Configure the environment",
    body: <>Copy <code>.env.example</code> to <code>.env.local</code> and set <code>DATABASE_URL</code> (for the local one: <code>postgres://postgres:postgres@127.0.0.1:5433/postgres</code> together with <code>DATABASE_POOL_MAX=1</code>). Hosted databases usually also need <code>DATABASE_SSL=require</code>. AI keys are optional: without them the app runs in clearly labelled demo mode.</>,
  },
  {
    title: "Run the migrations",
    body: <>Run <code>npm run db:seed</code>. It applies <code>db/migrations/*.sql</code> in order and loads the theme and template catalogue from <code>db/seed.sql</code>. Later upgrades only need <code>npm run db:migrate</code>.</>,
  },
  {
    title: "Connect Cloudflare R2 for images",
    body: <>Create an R2 bucket, allow public access (r2.dev URL or a custom domain), and create an API token with Object Read &amp; Write. Set <code>R2_ACCOUNT_ID</code>, <code>R2_ACCESS_KEY_ID</code>, <code>R2_SECRET_ACCESS_KEY</code>, <code>R2_BUCKET</code> and <code>R2_PUBLIC_URL</code>. Add a CORS rule allowing <code>GET</code> from your app&apos;s URL so posters can be exported. In development, files are kept in <code>.uploads/</code> until R2 is set.</>,
  },
  {
    title: "Restart and sign up",
    body: <>Restart <code>npm run dev</code>. The first account to sign up becomes the super administrator, who can then create the university and invite everyone else.</>,
  },
];

export default function SetupPage() {
  return (
    <div className="min-h-dvh bg-background px-4 py-12">
      <div className="mx-auto max-w-2xl">
        <Brand tone="light" suffix="· Setup" className="mb-8" />
        <Suspense fallback={<div className="skeleton h-24 rounded-2xl" />}>
          <ConfigStatus />
        </Suspense>
        <ol className="mt-8 space-y-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-4 rounded-2xl border border-border bg-surface p-5 shadow-card">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-royal-100 text-sm font-bold text-royal-700">{i + 1}</span>
              <div className="text-sm leading-relaxed text-muted [&_code]:rounded [&_code]:bg-background [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-xs [&_code]:text-foreground">
                <p className="mb-1 font-semibold text-foreground">{s.title}</p>
                {s.body}
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-8 text-center text-xs text-subtle">See README.md for deployment to Vercel and the full API reference.</p>
      </div>
    </div>
  );
}

/** Reads the server environment per request (not at build time). */
async function ConfigStatus() {
  await connection();
  const configured = isDatabaseConfigured();
  const r2 = configured && isR2Configured();
  return (
    <>
          {configured ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6">
              <p className="font-semibold text-emerald-800">The database is configured.</p>
              <p className="mt-1 text-sm text-emerald-700">Make sure the migrations have been run, then <Link href="/signup" className="font-semibold underline">create the first account</Link>.</p>
              <p className="mt-2 text-sm text-emerald-700">Image storage: {r2 ? "Cloudflare R2" : "local development folder (set the R2 variables before going to production)"}.</p>
            </div>
          ) : (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
              <p className="font-semibold text-amber-800">The database isn&apos;t configured yet.</p>
              <p className="mt-1 text-sm text-amber-700">The app needs a database for accounts, posters and storage. Follow these steps; it takes about five minutes.</p>
            </div>
          )}
    </>
  );
}
