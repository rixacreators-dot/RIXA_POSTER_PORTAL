"use client";

import { KeyRound, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shell/app-shell";
import { useSession } from "@/components/shell/session-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/input";
import { api } from "@/lib/api/client";
import { ROLE_LABELS } from "@/types/database";

export default function SettingsPage() {
  const { user, organizations, activeOrgId, setActiveOrgId } = useSession();
  const router = useRouter();
  const [fullName, setFullName] = React.useState(user.fullName);
  const [designation, setDesignation] = React.useState(user.designation ?? "");
  const [defaultOrg, setDefaultOrg] = React.useState(activeOrgId ?? "");
  const [saving, setSaving] = React.useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api("/api/profile", { method: "PUT", json: { full_name: fullName, designation, default_organization_id: defaultOrg || null } });
      if (defaultOrg) setActiveOrgId(defaultOrg);
      toast.success("Profile saved");
      router.refresh();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const orgName = (id: string | null) => organizations.find((o) => o.id === id)?.name ?? "All organizations";

  return (
    <>
      <PageHeader eyebrow="Account" title="Settings" description="Your profile appears on comments, approvals and activity history." />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Profile" />
          <CardBody>
            <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name" htmlFor="name" required><Input id="name" value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={120} required /></Field>
              <Field label="Designation" htmlFor="designation"><Input id="designation" value={designation} onChange={(e) => setDesignation(e.target.value)} maxLength={160} placeholder="e.g. Assistant Professor" /></Field>
              <Field label="Email" htmlFor="email" hint="Ask an administrator to change your email"><Input id="email" value={user.email ?? ""} disabled /></Field>
              <Field label="Default organization" htmlFor="org">
                <Select id="org" value={defaultOrg} onChange={(e) => setDefaultOrg(e.target.value)} disabled={organizations.length === 0}>
                  <option value="">None</option>
                  {organizations.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                </Select>
              </Field>
              <div className="sm:col-span-2"><Button type="submit" loading={saving}><Save /> Save profile</Button></div>
            </form>
          </CardBody>
        </Card>
        <PasswordCard />
        <Card>
          <CardHeader title="Your roles" description="Assigned by your administrator" />
          <CardBody>
            {user.roles.length === 0 ? (
              <p className="text-sm text-muted">No roles assigned yet.</p>
            ) : (
              <ul className="space-y-3">
                {user.roles.map((r) => (
                  <li key={r.id} className="text-sm">
                    <Badge tone={r.role === "super_admin" ? "dark" : "blue"}>{ROLE_LABELS[r.role]}</Badge>
                    <p className="mt-1 text-xs text-muted">{orgName(r.organization_id)}</p>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
    </>
  );
}

function PasswordCard() {
  const [currentPassword, setCurrentPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/api/auth/change-password", { method: "POST", json: { currentPassword, newPassword } });
      toast.success("Password changed. Your other devices were signed out.");
      setCurrentPassword("");
      setNewPassword("");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card className="lg:col-span-2">
      <CardHeader title="Password" />
      <CardBody>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field label="Current password" htmlFor="cur-pw" required><Input id="cur-pw" type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required /></Field>
          <Field label="New password" htmlFor="new-pw" hint="At least 8 characters" required><Input id="new-pw" type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required /></Field>
          <div className="sm:col-span-2"><Button type="submit" loading={busy} disabled={!currentPassword || newPassword.length < 8}><KeyRound /> Change password</Button></div>
        </form>
      </CardBody>
    </Card>
  );
}
