"use client";

import { Plus, Trash2, Wand2 } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { toast } from "sonner";
import { useSession } from "@/components/shell/session-provider";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { Field, Input, Select, Switch, Textarea } from "@/components/ui/input";
import { useApi } from "@/hooks/use-api";
import { api } from "@/lib/api/client";
import { canManageTemplates } from "@/lib/auth/permissions";
import { DEFAULT_FORMAT, LAYOUTS, THEMES, THEME_MAP, TYPOGRAPHY } from "@/modules/poster-engine/catalog";

type ThemeRow = { id: string; organization_id: string | null; key: string; is_active: boolean };
type TemplateRow = { id: string; organization_id: string | null; name: string; description: string | null; theme_key: string; layout_key: string; typography_key: string | null; is_active: boolean };

export function TemplatesPanel() {
  const { user, activeOrgId } = useSession();
  const data = useApi<{ templates: TemplateRow[]; themes: ThemeRow[] }>("/api/templates");
  const all = useApi<TemplateRow[]>("/api/admin/templates");
  const canManageOrg = activeOrgId ? canManageTemplates(user, activeOrgId) : false;
  const [scope, setScope] = React.useState<"org" | "global">(canManageOrg ? "org" : "global");
  const scopeOrg = scope === "org" ? activeOrgId : null;
  const canManageScope = scope === "org" ? canManageOrg : user.isSuperAdmin;
  const [creating, setCreating] = React.useState(false);
  const [del, setDel] = React.useState<TemplateRow | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);

  const themeActive = (key: string) => {
    const rows = data.data?.themes ?? [];
    const global = rows.find((r) => r.key === key && r.organization_id === null);
    const org = scopeOrg ? rows.find((r) => r.key === key && r.organization_id === scopeOrg) : undefined;
    if (global && !global.is_active) return { active: false, lockedByPlatform: scope === "org" };
    return { active: org ? org.is_active : true, lockedByPlatform: false };
  };

  const toggleTheme = async (key: string, isActive: boolean) => {
    setBusy(key);
    try {
      await api("/api/admin/themes", { method: "PATCH", json: { key, organizationId: scopeOrg, isActive } });
      data.reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!del) return;
    setBusy("delete");
    try {
      await api(`/api/admin/templates/${del.id}`, { method: "DELETE" });
      toast.success("Template deleted");
      setDel(null);
      all.reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  if (data.error) return <ErrorState message={data.error} onRetry={data.reload} />;
  const templates = (all.data ?? []).filter((t) => t.organization_id === scopeOrg);

  return (
    <div className="space-y-6">
      {(user.isSuperAdmin && canManageOrg) && (
        <div className="flex gap-1 rounded-xl bg-surface p-1 shadow-card sm:w-fit">
          {(["org", "global"] as const).map((s) => (
            <button key={s} onClick={() => setScope(s)} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${scope === s ? "bg-royal-100 text-royal-700" : "text-muted"}`}>{s === "org" ? "This organization" : "Platform defaults"}</button>
          ))}
        </div>
      )}

      <Card>
        <CardHeader title="Design themes" description="Disabled themes are never chosen by the variation engine. Each theme carries its own compatible layouts, typography and elements." />
        <CardBody>
          {data.loading ? <Skeleton className="h-48 w-full" /> : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {THEMES.map((t) => {
                const s = themeActive(t.key);
                return (
                  <div key={t.key} className="flex items-start gap-3 rounded-xl border border-border p-3">
                    <div className="flex h-12 w-12 shrink-0 overflow-hidden rounded-lg ring-1 ring-black/5" aria-hidden>
                      {[t.palette.background[0], t.palette.accent, t.palette.accent2].map((c, i) => <span key={i} className="flex-1" style={{ background: c }} />)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold">{t.name}</p>
                      <p className="line-clamp-2 text-xs text-muted">{t.description}</p>
                      <div className="mt-1.5 flex flex-wrap gap-1">{t.styles.slice(0, 3).map((st) => <Badge key={st}>{st.replace(/_/g, " ")}</Badge>)}</div>
                    </div>
                    <Switch checked={s.active} onChange={(v) => toggleTheme(t.key, v)} label="" disabled={!canManageScope || s.lockedByPlatform || busy === t.key} />
                  </div>
                );
              })}
            </div>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Templates" description="A template pins the first concept of a generation to a saved direction." action={canManageScope && <Button size="sm" onClick={() => setCreating(true)}><Plus /> New template</Button>} />
        <CardBody>
          {all.loading ? <Skeleton className="h-32 w-full" /> : templates.length === 0 ? (
            <EmptyState title="No templates yet" />
          ) : (
            <ul className="divide-y divide-border">
              {templates.map((t) => (
                <li key={t.id} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{t.name} {!t.is_active && <Badge tone="amber">Inactive</Badge>}</p>
                    <p className="text-xs text-muted">{THEME_MAP[t.theme_key]?.name ?? t.theme_key} · {LAYOUTS[t.layout_key]?.name ?? t.layout_key} · {TYPOGRAPHY[t.typography_key ?? ""]?.name ?? "Auto type"}</p>
                  </div>
                  <Link href={`/create-poster?template=${t.id}`} className={buttonVariants({ variant: "secondary", size: "sm" })}><Wand2 /> Use</Link>
                  {canManageScope && <Button variant="ghost" size="sm" onClick={() => setDel(t)} aria-label={`Delete ${t.name}`}><Trash2 /></Button>}
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      <CreateTemplate open={creating} onClose={() => setCreating(false)} organizationId={scopeOrg} onDone={() => { setCreating(false); all.reload(); data.reload(); }} />
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} onConfirm={remove} loading={busy === "delete"} danger title={`Delete ${del?.name}?`} description="Existing posters made from it are not affected." confirmLabel="Delete" />
    </div>
  );
}

function CreateTemplate({ open, onClose, organizationId, onDone }: { open: boolean; onClose: () => void; organizationId: string | null; onDone: () => void }) {
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [themeKey, setThemeKey] = React.useState(THEMES[0].key);
  const theme = THEME_MAP[themeKey];
  const [layoutKey, setLayoutKey] = React.useState(theme.layouts[0]);
  const [typographyKey, setTypographyKey] = React.useState(theme.typography[0]);
  const [active, setActive] = React.useState(true);
  const [busy, setBusy] = React.useState(false);

  const submit = async () => {
    setBusy(true);
    try {
      await api("/api/admin/templates", { method: "POST", json: { organization_id: organizationId, name, description, theme_key: themeKey, layout_key: layoutKey, typography_key: typographyKey, format: DEFAULT_FORMAT, is_active: active } });
      toast.success("Template created");
      setName("");
      setDescription("");
      onDone();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title="New template" description="Only combinations the theme was designed for are offered." footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={submit} loading={busy} disabled={!name.trim()}>Create</Button></>}>
      <div className="space-y-4">
        <Field label="Name" htmlFor="t-name" required><Input id="t-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Research Excellence — Gold" /></Field>
        <Field label="Description" htmlFor="t-desc"><Textarea id="t-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} className="min-h-16" /></Field>
        <Field label="Theme" htmlFor="t-theme">
          <Select id="t-theme" value={themeKey} onChange={(e) => { const k = e.target.value; setThemeKey(k); setLayoutKey(THEME_MAP[k].layouts[0]); setTypographyKey(THEME_MAP[k].typography[0]); }}>{THEMES.map((t) => <option key={t.key} value={t.key}>{t.name}</option>)}</Select>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Layout" htmlFor="t-layout">
            <Select id="t-layout" value={layoutKey} onChange={(e) => setLayoutKey(e.target.value)}>{theme.layouts.map((l) => <option key={l} value={l}>{LAYOUTS[l]?.name ?? l}{LAYOUTS[l]?.needsPhoto ? " (needs photo)" : ""}</option>)}</Select>
          </Field>
          <Field label="Typography" htmlFor="t-type">
            <Select id="t-type" value={typographyKey} onChange={(e) => setTypographyKey(e.target.value)}>{theme.typography.map((t) => <option key={t} value={t}>{TYPOGRAPHY[t]?.name ?? t}</option>)}</Select>
          </Field>
        </div>
        <Switch checked={active} onChange={setActive} label="Active" />
      </div>
    </Dialog>
  );
}
