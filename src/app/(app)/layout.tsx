import { Suspense } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { SessionProvider } from "@/components/shell/session-provider";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { Organization } from "@/types/database";

/** Authenticated area. The session read streams in behind Suspense (Cache Components). */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <AuthedShell>{children}</AuthedShell>
    </Suspense>
  );
}

async function AuthedShell({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const supabase = await createClient();
  const [{ data: organizations }, { data: profile }] = await Promise.all([
    supabase.from("organizations").select("*").order("name"),
    supabase.from("profiles").select("default_organization_id").eq("id", user.id).maybeSingle(),
  ]);
  return (
    <SessionProvider user={user} organizations={(organizations ?? []) as Organization[]} defaultOrgId={profile?.default_organization_id ?? null}>
      <AppShell>{children}</AppShell>
    </SessionProvider>
  );
}

function ShellSkeleton() {
  return (
    <div className="min-h-dvh lg:pl-64">
      <aside className="fixed inset-y-0 left-0 hidden w-64 bg-navy-950 lg:block" />
      <div className="mx-auto max-w-[1400px] px-4 py-10 sm:px-6 lg:px-10">
        <div className="skeleton mb-3 h-8 w-64 rounded-xl" />
        <div className="skeleton mb-10 h-4 w-96 max-w-full rounded-lg" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="skeleton h-32 rounded-2xl" />
          ))}
        </div>
      </div>
    </div>
  );
}
