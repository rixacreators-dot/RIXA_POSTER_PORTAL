import { Sparkles } from "lucide-react";
import Link from "next/link";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata = { title: "Setup" };

const STEPS: { title: string; body: React.ReactNode }[] = [
  {
    title: "Create a Supabase project",
    body: <>At <a className="font-semibold text-royal-600 hover:underline" href="https://supabase.com/dashboard" target="_blank" rel="noreferrer">supabase.com/dashboard</a>, create a project. Copy the Project URL, the anon key and the service-role key from Project Settings → API.</>,
  },
  {
    title: "Run the database migration",
    body: <>Open the SQL editor and run <code>supabase/migrations/20261205000001_initial_schema.sql</code>, then <code>supabase/seed.sql</code>. (With the Supabase CLI: <code>supabase db push</code>.) This creates the tables, row-level security, helper functions and the <code>poster-assets</code> storage bucket.</>,
  },
  {
    title: "Configure the environment",
    body: <>Copy <code>.env.example</code> to <code>.env.local</code> and fill in <code>NEXT_PUBLIC_SUPABASE_URL</code>, <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> and <code>SUPABASE_SERVICE_ROLE_KEY</code>. AI keys are optional: without them the app runs in clearly labelled demo mode.</>,
  },
  {
    title: "Set the auth redirect URL",
    body: <>In Authentication → URL Configuration, set the Site URL to your app URL and add <code>{"<your-url>"}/auth/callback</code> to the redirect URLs.</>,
  },
  {
    title: "Restart and sign up",
    body: <>Restart <code>npm run dev</code>. The first account to sign up becomes the super administrator, who can then create the university and invite everyone else.</>,
  },
];

export default function SetupPage() {
  const configured = isSupabaseConfigured();
  return (
    <div className="min-h-dvh bg-background px-4 py-12">
      <div className="mx-auto max-w-2xl">
        <div className="mb-8 flex items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-royal-500 via-violet-500 to-fuchsia-400 text-white"><Sparkles className="h-5 w-5" /></span>
          <span className="font-display text-lg font-bold">Campus Canvas AI · Setup</span>
        </div>
        {configured ? (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6">
            <p className="font-semibold text-emerald-800">Supabase is configured.</p>
            <p className="mt-1 text-sm text-emerald-700">Make sure the migration has been run, then <Link href="/signup" className="font-semibold underline">create the first account</Link>.</p>
          </div>
        ) : (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
            <p className="font-semibold text-amber-800">Supabase isn&apos;t configured yet.</p>
            <p className="mt-1 text-sm text-amber-700">The app needs a database for accounts, posters and storage. Follow these steps; it takes about five minutes.</p>
          </div>
        )}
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
