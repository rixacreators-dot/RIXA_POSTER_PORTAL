"use client";

import { CheckCircle2, CircleDashed, Save } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { useSession } from "@/components/shell/session-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ErrorState, Notice, Skeleton } from "@/components/ui/feedback";
import { Field, Input, Select, Switch } from "@/components/ui/input";
import { useApi } from "@/hooks/use-api";
import { api } from "@/lib/api/client";
import { canManageOrganization } from "@/lib/auth/permissions";
import type { AiSettings } from "@/modules/ai/providers";

type Response = {
  settings: AiSettings & { organization_id: string | null };
  inherited: boolean;
  credentials: { anthropic: boolean; openai: boolean; stability: boolean; cloudflare: boolean; defaultLlm: string; defaultImage: string; defaultModels: Record<string, string> };
  usage: { jobs: number; failed: number; partial: number; demo: number; images: number; tokens: number; costUsd: number };
};

export function AiSettingsPanel() {
  const { user, activeOrgId } = useSession();
  const canOrg = activeOrgId ? canManageOrganization(user, activeOrgId) : false;
  const [scope, setScope] = React.useState<"org" | "global">(canOrg ? "org" : "global");
  const orgId = scope === "org" ? activeOrgId : null;
  const { data, error, loading, reload } = useApi<Response>(orgId ? `/api/admin/ai-settings?organizationId=${orgId}` : "/api/admin/ai-settings", [orgId]);

  return (
    <div className="space-y-6">
      {user.isSuperAdmin && canOrg && (
        <div className="flex gap-1 rounded-xl bg-surface p-1 shadow-card sm:w-fit">
          {(["org", "global"] as const).map((s) => (
            <button key={s} onClick={() => setScope(s)} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${scope === s ? "bg-royal-100 text-royal-700" : "text-muted"}`}>{s === "org" ? "This organization" : "Platform defaults"}</button>
          ))}
        </div>
      )}
      {error ? <ErrorState message={error} onRetry={reload} /> : loading || !data ? <Skeleton className="h-96 w-full rounded-2xl" /> : <SettingsForm key={`${orgId}`} data={data} orgId={orgId} onSaved={reload} />}
    </div>
  );
}

function SettingsForm({ data, orgId, onSaved }: { data: Response; orgId: string | null; onSaved: () => void }) {
  const [s, setS] = React.useState<AiSettings>(data.settings);
  const [budget, setBudget] = React.useState(data.settings.monthly_budget_usd?.toString() ?? "");
  const [saving, setSaving] = React.useState(false);
  const c = data.credentials;
  const set = <K extends keyof AiSettings>(k: K, v: AiSettings[K]) => setS((x) => ({ ...x, [k]: v }));
  const noKeys = !c.anthropic && !c.openai && !c.stability;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api("/api/admin/ai-settings", {
        method: "PUT",
        json: {
          organization_id: orgId, llm_provider: s.llm_provider, llm_model: s.llm_model, image_provider: s.image_provider, image_model: s.image_model,
          force_demo_mode: s.force_demo_mode, max_concepts: Number(s.max_concepts), monthly_budget_usd: budget === "" ? null : Number(budget), generations_per_hour: Number(s.generations_per_hour),
        },
      });
      toast.success("AI settings saved");
      onSaved();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="grid gap-6 xl:grid-cols-3">
      <div className="space-y-6 xl:col-span-2">
        {noKeys && <Notice tone="warning" title="Demo mode — no AI provider keys on the server">Posters are designed by the procedural engine and clearly labelled as demo. Add ANTHROPIC_API_KEY, OPENAI_API_KEY or STABILITY_API_KEY to the server environment to enable AI briefs and artwork.</Notice>}
        {data.inherited && orgId && <Notice tone="info">This organization uses the platform defaults. Saving creates organization-specific settings.</Notice>}
        <Card>
          <CardHeader title="Providers" description="API keys live only in server environment variables. They are never stored in the database or sent to the browser." />
          <CardBody className="grid gap-4 sm:grid-cols-2">
            <Field label="Design-brief model provider" htmlFor="llm">
              <Select id="llm" value={s.llm_provider} onChange={(e) => set("llm_provider", e.target.value as AiSettings["llm_provider"])}>
                <option value="auto">Auto (first configured)</option>
                <option value="anthropic">Anthropic Claude</option>
                <option value="openai">OpenAI-compatible</option>
                <option value="none">None (rule-based brief)</option>
              </Select>
            </Field>
            <Field label="Model override" htmlFor="llm-model" hint={`Default: ${s.llm_provider === "openai" ? c.defaultModels.openai : c.defaultModels.anthropic}`}>
              <Input id="llm-model" value={s.llm_model ?? ""} onChange={(e) => set("llm_model", e.target.value || null)} placeholder="Leave empty for the default" />
            </Field>
            <Field label="Artwork image provider" htmlFor="img">
              <Select id="img" value={s.image_provider} onChange={(e) => set("image_provider", e.target.value as AiSettings["image_provider"])}>
                <option value="auto">Auto (first configured)</option>
                <option value="openai">OpenAI Images</option>
                <option value="stability">Stability AI</option>
                <option value="cloudflare">Cloudflare Workers AI (free daily)</option>
                <option value="none">None (procedural backgrounds)</option>
              </Select>
            </Field>
            <Field label="Image model override" htmlFor="img-model" hint={`Default: ${s.image_provider === "stability" ? c.defaultModels.stability : s.image_provider === "cloudflare" ? c.defaultModels.cloudflare : c.defaultModels.openaiImage}`}>
              <Input id="img-model" value={s.image_model ?? ""} onChange={(e) => set("image_model", e.target.value || null)} placeholder="Leave empty for the default" />
            </Field>
            <div className="sm:col-span-2"><Switch checked={s.force_demo_mode} onChange={(v) => set("force_demo_mode", v)} label="Force demo mode (never call paid providers)" /></div>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Generation limits" />
          <CardBody className="grid gap-4 sm:grid-cols-3">
            <Field label="Max concepts per run" htmlFor="max">
              <Select id="max" value={s.max_concepts} onChange={(e) => set("max_concepts", Number(e.target.value))}>{[4, 6, 8].map((n) => <option key={n} value={n}>{n}</option>)}</Select>
            </Field>
            <Field label="Generations per user per hour" htmlFor="rate"><Input id="rate" type="number" min={1} max={1000} value={s.generations_per_hour} onChange={(e) => set("generations_per_hour", Number(e.target.value))} /></Field>
            <Field label="Monthly budget (USD)" htmlFor="budget" hint="Empty = no limit"><Input id="budget" type="number" min={0} step="0.01" value={budget} onChange={(e) => setBudget(e.target.value)} /></Field>
          </CardBody>
        </Card>
        <Button type="submit" loading={saving}><Save /> Save settings</Button>
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader title="Server credentials" />
          <CardBody>
            <ul className="space-y-2.5 text-sm">
              {([["anthropic", "Anthropic"], ["openai", "OpenAI"], ["stability", "Stability AI"], ["cloudflare", "Cloudflare Workers AI"]] as const).map(([k, label]) => (
                <li key={k} className="flex items-center justify-between">
                  <span>{label}</span>
                  {c[k] ? <Badge tone="green"><CheckCircle2 className="h-3 w-3" /> Configured</Badge> : <Badge><CircleDashed className="h-3 w-3" /> Not set</Badge>}
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Usage · last 30 days" description="Costs are estimates from token and image counts." />
          <CardBody>
            <dl className="grid grid-cols-2 gap-4">
              <Stat label="Generation jobs" value={data.usage.jobs.toLocaleString()} />
              <Stat label="Estimated cost" value={`$${data.usage.costUsd.toFixed(2)}`} />
              <Stat label="AI images" value={data.usage.images.toLocaleString()} />
              <Stat label="Tokens" value={data.usage.tokens.toLocaleString()} />
              <Stat label="Failed" value={data.usage.failed.toLocaleString()} />
              <Stat label="Demo runs" value={data.usage.demo.toLocaleString()} />
            </dl>
          </CardBody>
        </Card>
      </div>
    </form>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="font-display text-xl font-bold tabular-nums">{value}</dd>
    </div>
  );
}
