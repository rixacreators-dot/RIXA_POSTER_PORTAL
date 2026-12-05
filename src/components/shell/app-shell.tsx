"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Building2, CheckCircle2, ChevronDown, Images, LayoutDashboard, LogOut, Menu, Settings, Shield, Sparkles, Wand2, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import * as React from "react";
import { canAccessAdmin, isReviewer, primaryRole } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/client";
import { ROLE_LABELS } from "@/types/database";
import { cn } from "@/utils/cn";
import { useSession } from "./session-provider";

type NavItem = { href: string; label: string; icon: React.ComponentType<{ className?: string }>; show?: boolean };

function useNav(): NavItem[] {
  const { user } = useSession();
  return [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/create-poster", label: "Create Poster", icon: Wand2 },
    { href: "/gallery", label: "Gallery", icon: Images },
    { href: "/approvals", label: "Approvals", icon: CheckCircle2, show: isReviewer(user) },
    { href: "/admin", label: "Administration", icon: Shield, show: canAccessAdmin(user) },
    { href: "/settings", label: "Settings", icon: Settings },
  ].filter((i) => i.show !== false);
}

function Brand() {
  return (
    <Link href="/dashboard" className="flex items-center gap-2.5 px-2">
      <span className="relative grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-royal-500 via-violet-500 to-fuchsia-400 shadow-lg shadow-violet-900/40">
        <Sparkles className="h-4.5 w-4.5 text-white" />
      </span>
      <span className="leading-tight">
        <span className="block font-display text-[15px] font-bold tracking-tight text-white">Campus Canvas</span>
        <span className="block text-[10px] font-semibold uppercase tracking-[0.22em] text-royal-400">AI Studio</span>
      </span>
    </Link>
  );
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const nav = useNav();
  return (
    <nav className="mt-8 flex flex-col gap-1" aria-label="Main">
      {nav.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn("group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors", active ? "text-white" : "text-slate-300/80 hover:bg-white/5 hover:text-white")}
          >
            {active && <motion.span layoutId="nav-active" className="absolute inset-0 rounded-xl bg-gradient-to-r from-royal-600/90 to-violet-600/80 shadow-lg shadow-royal-900/40" transition={{ type: "spring", stiffness: 420, damping: 36 }} />}
            <item.icon className="relative h-[18px] w-[18px]" />
            <span className="relative">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function OrgSwitcher() {
  const { organizations, activeOrgId, setActiveOrgId } = useSession();
  if (organizations.length === 0) return null;
  return (
    <div className="mt-6 px-1">
      <label htmlFor="org-switcher" className="mb-1.5 block px-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">Organization</label>
      <div className="relative">
        <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-royal-400" />
        <select
          id="org-switcher"
          value={activeOrgId ?? ""}
          onChange={(e) => setActiveOrgId(e.target.value)}
          className="h-10 w-full appearance-none rounded-xl border border-white/10 bg-white/5 pl-9 pr-8 text-sm font-medium text-white focus:border-royal-400 focus:outline-none"
        >
          {organizations.map((o) => (
            <option key={o.id} value={o.id} className="text-foreground">{o.name}</option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      </div>
    </div>
  );
}

function UserCard() {
  const { user } = useSession();
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const signOut = async () => {
    setBusy(true);
    await createClient().auth.signOut();
    router.replace("/login");
    router.refresh();
  };
  const initials = user.fullName.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <div className="mt-auto rounded-2xl border border-white/10 bg-white/5 p-3">
      <div className="flex items-center gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-royal-500 to-violet-500 text-xs font-bold text-white">{initials}</span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-white">{user.fullName}</p>
          <p className="truncate text-[11px] text-slate-400">{ROLE_LABELS[primaryRole(user)]}</p>
        </div>
        <button onClick={signOut} disabled={busy} className="ml-auto rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white" aria-label="Sign out">
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-navy-950 px-4 py-6">
      <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 animate-float rounded-full bg-royal-600/25 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-28 h-72 w-72 animate-float rounded-full bg-violet-600/25 blur-3xl [animation-delay:-6s]" />
      <div className="relative flex h-full flex-col">
        <Brand />
        <OrgSwitcher />
        <NavLinks onNavigate={onNavigate} />
        <UserCard />
        <p className="mt-3 text-center text-[10px] tracking-wide text-slate-500">by RIXA AI STUDIO</p>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  const pathname = usePathname();
  const fullBleed = pathname.startsWith("/poster-editor");
  return (
    <div className="min-h-dvh lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 lg:block">
        <SidebarContent />
      </aside>

      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-surface/85 px-4 backdrop-blur lg:hidden">
        <button onClick={() => setOpen(true)} className="rounded-lg p-2 text-muted hover:bg-royal-100/60" aria-label="Open navigation">
          <Menu className="h-5 w-5" />
        </button>
        <span className="font-display font-bold">Campus Canvas AI</span>
      </header>

      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-navy-950/60" onClick={() => setOpen(false)} />
            <motion.div className="absolute inset-y-0 left-0 w-72" initial={{ x: -300 }} animate={{ x: 0 }} exit={{ x: -300 }} transition={{ type: "spring", stiffness: 380, damping: 38 }}>
              <SidebarContent onNavigate={() => setOpen(false)} />
              <button onClick={() => setOpen(false)} className="absolute right-3 top-5 rounded-lg p-2 text-slate-300 hover:bg-white/10" aria-label="Close navigation">
                <X className="h-5 w-5" />
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <main className={cn(fullBleed ? "" : "mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-10 lg:py-10")}>
        <AnimatePresence mode="wait">
          <motion.div key={pathname.split("/")[1]} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.22, ease: "easeOut" }}>
            {children}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}

export function PageHeader({ title, description, actions, eyebrow }: { title: string; description?: string; actions?: React.ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-royal-600">{eyebrow}</p>}
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-[28px]">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
