import { Suspense } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { SessionProvider } from "@/components/shell/session-provider";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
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
  const sql = db();
  const [organizations, [profile]] = await Promise.all([
    user.isSuperAdmin
      ? sql<Organization[]>`select * from organizations order by name`
      : sql<Organization[]>`select o.* from organizations o join organization_members m on m.organization_id = o.id where m.user_id = ${user.id} order by o.name`,
    sql<{ default_organization_id: string | null }[]>`select default_organization_id from users where id = ${user.id}`,
  ]);
  return (
    <SessionProvider user={user} organizations={[...organizations]} defaultOrgId={profile?.default_organization_id ?? null}>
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
