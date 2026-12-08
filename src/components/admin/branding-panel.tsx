"use client";

import { ImagePlus, QrCode, Save, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { useSession } from "@/components/shell/session-provider";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, Input, Select, Switch, Textarea } from "@/components/ui/input";
import { api, uploadAsset } from "@/lib/api/client";
import type { Organization } from "@/types/database";
import { pickImage } from "./hierarchy-panel";

const POSITIONS: { value: Organization["logo_position"]; label: string }[] = [
  { value: "top_left", label: "Top left" },
  { value: "top_center", label: "Top center" },
  { value: "top_right", label: "Top right" },
  { value: "bottom_footer", label: "Footer" },
];

export function BrandingPanel() {
  const { activeOrg } = useSession();
  if (!activeOrg) return null;
  return <BrandingForm key={activeOrg.id} org={activeOrg} />;
}

function BrandingForm({ org }: { org: Organization }) {
  const router = useRouter();
  const [form, setForm] = React.useState({
    name: org.name, short_name: org.short_name ?? "", website: org.website ?? "", address: org.address ?? "", logo_url: org.logo_url,
    contact_phone: org.contact_phone ?? "", qr_url: org.qr_url, header_url: org.header_url,
    primary_color: org.primary_color, secondary_color: org.secondary_color, accent_color: org.accent_color,
    logo_position: org.logo_position, branding_locked: org.branding_locked, approval_required: org.approval_required,
  });
  const [saving, setSaving] = React.useState(false);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  const upload = async () => {
    const file = await pickImage();
    if (!file) return;
    const t = toast.loading("Uploading official logo…");
    try {
      const asset = await uploadAsset(file, org.id, "logo");
      set("logo_url", asset.public_url);
      toast.success("Logo uploaded — save to apply", { id: t });
    } catch (e) {
      toast.error((e as Error).message, { id: t });
    }
  };

  const uploadHeader = async () => {
    const file = await pickImage();
    if (!file) return;
    const t = toast.loading("Uploading header banner…");
    try {
      const asset = await uploadAsset(file, org.id, "header");
      set("header_url", asset.public_url);
      toast.success("Header uploaded — save to apply", { id: t });
    } catch (e) {
      toast.error((e as Error).message, { id: t });
    }
  };

  const uploadQr = async () => {
    const file = await pickImage();
    if (!file) return;
    const t = toast.loading("Uploading QR code…");
    try {
      const asset = await uploadAsset(file, org.id, "qr");
      set("qr_url", asset.public_url);
      toast.success("QR code uploaded — save to apply", { id: t });
    } catch (e) {
      toast.error((e as Error).message, { id: t });
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api(`/api/organizations/${org.id}`, { method: "PUT", json: form });
      toast.success("Branding saved. New posters use it immediately.");
      router.refresh();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="grid gap-6 xl:grid-cols-3">
      <Card className="xl:col-span-2">
        <CardHeader title="Institution identity" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="b-name" required><Input id="b-name" value={form.name} onChange={(e) => set("name", e.target.value)} /></Field>
          <Field label="Short name" htmlFor="b-short"><Input id="b-short" value={form.short_name} onChange={(e) => set("short_name", e.target.value)} /></Field>
          <Field label="Website" htmlFor="b-web"><Input id="b-web" type="url" value={form.website} onChange={(e) => set("website", e.target.value)} placeholder="https://" /></Field>
          <Field label="Contact phone" htmlFor="b-phone" hint="Shown in the poster footer">
            <Input id="b-phone" value={form.contact_phone} onChange={(e) => set("contact_phone", e.target.value)} placeholder="+91 844 844 8909" maxLength={40} />
          </Field>
          <Field label="Address" htmlFor="b-addr"><Textarea id="b-addr" value={form.address} onChange={(e) => set("address", e.target.value)} className="min-h-10" /></Field>
          <div className="sm:col-span-2">
            <p className="mb-2 text-sm font-semibold">Brand colours</p>
            <div className="flex flex-wrap gap-4">
              {(["primary_color", "secondary_color", "accent_color"] as const).map((k) => (
                <label key={k} className="flex items-center gap-2 text-sm">
                  <input type="color" value={form[k]} onChange={(e) => set(k, e.target.value)} className="h-10 w-12 cursor-pointer rounded-lg border border-border" />
                  <span><span className="block font-medium capitalize">{k.replace("_color", "")}</span><span className="text-xs tabular-nums text-subtle">{form[k]}</span></span>
                </label>
              ))}
            </div>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Official logo" description="Placed on every poster, never stretched or recoloured." />
        <CardBody className="space-y-4">
          <div className="checkerboard grid h-36 place-items-center rounded-xl ring-1 ring-border">
            {form.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={form.logo_url} alt="Official logo" className="max-h-28 max-w-[80%] object-contain" />
            ) : (
              <span className="text-sm text-subtle">No logo uploaded</span>
            )}
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={upload}><ImagePlus /> {form.logo_url ? "Replace logo" : "Upload logo"}</Button>
          <Field label="Logo position" htmlFor="b-pos">
            <Select id="b-pos" value={form.logo_position} onChange={(e) => set("logo_position", e.target.value as Organization["logo_position"])}>
              {POSITIONS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </Select>
          </Field>
          <Switch checked={form.branding_locked} onChange={(v) => set("branding_locked", v)} label="Lock branding in the editor" />
          <p className="-mt-2 text-xs text-subtle">When locked, only university administrators can move or change the official logo and institution name.</p>
          <div className="border-t border-border pt-4">
            <p className="text-sm font-semibold">Footer QR code</p>
            <p className="mb-3 text-xs text-subtle">Upload your official QR (e.g. the admissions link). Without one, a QR code is made from the website.</p>
            <div className="flex items-center gap-3">
              <div className="grid h-20 w-20 shrink-0 place-items-center rounded-lg bg-white ring-1 ring-border">
                {form.qr_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={form.qr_url} alt="QR code" className="h-16 w-16 object-contain" />
                ) : (
                  <QrCode className="size-8 text-subtle" aria-hidden />
                )}
              </div>
              <div className="flex flex-col gap-2">
                <Button type="button" variant="secondary" size="sm" onClick={uploadQr}><ImagePlus /> {form.qr_url ? "Replace QR" : "Upload QR"}</Button>
                {form.qr_url && <Button type="button" variant="ghost" size="sm" onClick={() => set("qr_url", null)}><Trash2 /> Remove</Button>}
              </div>
            </div>
          </div>
          <Switch checked={form.approval_required} onChange={(v) => set("approval_required", v)} label="Require approval before publishing" />
        </CardBody>
      </Card>
      <Card className="xl:col-span-3">
        <CardHeader title="Poster header banner" description="Your official header (university logo, name and accreditation) as one wide image, ideally a transparent PNG. When set, it appears at the top of every poster instead of the separate logos." />
        <CardBody className="space-y-3">
          <div className="checkerboard grid min-h-24 place-items-center rounded-xl p-3 ring-1 ring-border">
            {form.header_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={form.header_url} alt="Poster header banner" className="max-h-28 w-auto max-w-full object-contain" />
            ) : (
              <span className="text-sm text-subtle">No header banner — posters use the logos above</span>
            )}
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={uploadHeader}><ImagePlus /> {form.header_url ? "Replace header" : "Upload header"}</Button>
            {form.header_url && <Button type="button" variant="ghost" size="sm" onClick={() => set("header_url", null)}><Trash2 /> Remove</Button>}
          </div>
        </CardBody>
      </Card>
      <div className="xl:col-span-3"><Button type="submit" loading={saving}><Save /> Save branding</Button></div>
    </form>
  );
}
