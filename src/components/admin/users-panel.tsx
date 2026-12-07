"use client";

import { Copy, KeyRound, Plus, Search, ShieldPlus, UserMinus, UserPlus, X } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { useSession } from "@/components/shell/session-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { Field, Input, Select, Switch } from "@/components/ui/input";
import { useApi } from "@/hooks/use-api";
import { api } from "@/lib/api/client";
import { ROLE_LABELS, type AppRole, type Department, type School, type UserRoleRow } from "@/types/database";

type AdminUser = {
  id: string; email: string | null; full_name: string | null; designation: string | null; is_active: boolean; created_at: string; pending: boolean; last_login_at: string | null;
  memberships: { organization_id: string; school_id: string | null; department_id: string | null }[];
  roles: UserRoleRow[];
};

const ORG_ROLES: AppRole[] = ["university_admin", "dean", "hod", "faculty", "designer"];

export function UsersPanel() {
  const { user: me, activeOrgId } = useSession();
  const orgId = activeOrgId;
  const users = useApi<AdminUser[]>(orgId ? `/api/admin/users?organizationId=${orgId}` : "/api/admin/users", [orgId]);
  const schools = useApi<School[]>(orgId ? `/api/schools?organizationId=${orgId}` : null, [orgId]);
  const departments = useApi<Department[]>(orgId ? `/api/departments?organizationId=${orgId}` : null, [orgId]);
  const [q, setQ] = React.useState("");
  const [inviting, setInviting] = React.useState(false);
  const [roleFor, setRoleFor] = React.useState<AdminUser | null>(null);
  const [removing, setRemoving] = React.useState<AdminUser | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [shareLink, setShareLink] = React.useState<{ title: string; email: string | null; url: string } | null>(null);

  const schoolName = (id: string | null) => schools.data?.find((s) => s.id === id)?.name;
  const deptName = (id: string | null) => departments.data?.find((d) => d.id === id)?.name;
  const list = (users.data ?? []).filter((u) => !q || `${u.full_name} ${u.email}`.toLowerCase().includes(q.toLowerCase()));

  const act = async (fn: () => Promise<unknown>, msg: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(msg);
      users.reload();
      return true;
    } catch (e) {
      toast.error((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const revoke = (r: UserRoleRow) => act(() => api(`/api/admin/roles?id=${r.id}`, { method: "DELETE" }), "Role revoked");
  const setActive = (u: AdminUser, isActive: boolean) => orgId && act(() => api(`/api/admin/users/${u.id}`, { method: "PATCH", json: { organizationId: orgId, isActive } }), isActive ? "Account activated" : "Account deactivated");

  const sendLink = async (u: AdminUser) => {
    if (!orgId) return;
    setBusy(true);
    try {
      const res = await api<{ purpose: "invite" | "reset"; emailed: boolean; link: string | null }>(`/api/admin/users/${u.id}/reset-link`, { method: "POST", json: { organizationId: orgId } });
      if (res.link) setShareLink({ title: res.purpose === "invite" ? "Invitation link" : "Password reset link", email: u.email, url: res.link });
      else toast.success(res.purpose === "invite" ? "Invitation email sent again" : "Password reset email sent");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (users.error) return <ErrorState message={users.error} onRetry={users.reload} />;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative max-w-xs flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
          <Input aria-label="Search users" placeholder="Search name or email…" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
        </div>
        {orgId && <Button onClick={() => setInviting(true)} className="ml-auto"><UserPlus /> Invite user</Button>}
      </div>
      <Card className="overflow-x-auto">
        {users.loading ? (
          <div className="space-y-2 p-4">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
        ) : list.length === 0 ? (
          <EmptyState title="No users" className="py-12" />
        ) : (
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-border text-left text-xs uppercase tracking-wider text-subtle">
              <tr><th className="px-4 py-3 font-semibold">User</th><th className="px-4 py-3 font-semibold">Placement</th><th className="px-4 py-3 font-semibold">Roles</th><th className="px-4 py-3 font-semibold">Active</th><th className="px-4 py-3" /></tr>
            </thead>
            <tbody>
              {list.map((u) => {
                const m = u.memberships.find((x) => x.organization_id === orgId);
                return (
                  <tr key={u.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-3">
                      <p className="font-semibold">{u.full_name || "—"}{u.id === me.id && <span className="ml-1.5 text-xs font-normal text-subtle">(you)</span>}</p>
                      <p className="text-xs text-muted">{u.email}{u.pending && <Badge tone="amber" className="ml-1.5">Invite pending</Badge>}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted">{[schoolName(m?.school_id ?? null), deptName(m?.department_id ?? null)].filter(Boolean).join(" · ") || "—"}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {u.roles.map((r) => (
                          <Badge key={r.id} tone={r.role === "super_admin" ? "dark" : r.role === "university_admin" ? "violet" : "blue"} className="pr-1">
                            {ROLE_LABELS[r.role]}
                            {r.role === "dean" && r.school_id ? ` · ${schoolName(r.school_id) ?? ""}` : ""}
                            {r.role === "hod" && r.department_id ? ` · ${deptName(r.department_id) ?? ""}` : ""}
                            {(r.role !== "super_admin" || me.isSuperAdmin) && (
                              <button onClick={() => revoke(r)} className="ml-0.5 rounded-full p-0.5 hover:bg-black/10" aria-label={`Revoke ${ROLE_LABELS[r.role]}`}><X className="h-3 w-3" /></button>
                            )}
                          </Badge>
                        ))}
                        {orgId && <button onClick={() => setRoleFor(u)} className="inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold text-royal-600 hover:bg-royal-100" aria-label={`Add role for ${u.full_name}`}><Plus className="h-3 w-3" /> Role</button>}
                      </div>
                    </td>
                    <td className="px-4 py-3">{orgId && u.id !== me.id ? <Switch checked={u.is_active} onChange={(v) => setActive(u, v)} label="" disabled={busy} /> : <Badge tone={u.is_active ? "green" : "red"}>{u.is_active ? "Active" : "Inactive"}</Badge>}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      {orgId && u.id !== me.id && m && u.is_active && (
                        <Button size="sm" variant="ghost" onClick={() => sendLink(u)} disabled={busy} title={u.pending ? "Re-send invitation" : "Send password reset link"} aria-label={`${u.pending ? "Re-send invitation to" : "Send password reset link to"} ${u.full_name}`}><KeyRound /></Button>
                      )}
                      {orgId && u.id !== me.id && m && <Button size="sm" variant="ghost" onClick={() => setRemoving(u)} aria-label={`Remove ${u.full_name}`}><UserMinus /></Button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>

      {orgId && (
        <>
          <InviteDialog open={inviting} onClose={() => setInviting(false)} orgId={orgId} schools={schools.data ?? []} departments={departments.data ?? []} onDone={(link) => { setInviting(false); users.reload(); if (link) setShareLink(link); }} />
          <RoleDialog user={roleFor} onClose={() => setRoleFor(null)} orgId={orgId} schools={schools.data ?? []} departments={departments.data ?? []} onDone={() => { setRoleFor(null); users.reload(); }} />
        </>
      )}
      <ShareLinkDialog link={shareLink} onClose={() => setShareLink(null)} />
      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        loading={busy}
        danger
        title={`Remove ${removing?.full_name ?? "user"}?`}
        description="They lose access to this organization and all their roles in it. Their posters stay."
        confirmLabel="Remove"
        onConfirm={async () => { if (removing && orgId && (await act(() => api(`/api/admin/users/${removing.id}?organizationId=${orgId}`, { method: "DELETE" }), "Member removed"))) setRemoving(null); }}
      />
    </>
  );
}

function PlacementFields({ role, schoolId, setSchoolId, departmentId, setDepartmentId, schools, departments }: { role: AppRole; schoolId: string; setSchoolId: (v: string) => void; departmentId: string; setDepartmentId: (v: string) => void; schools: School[]; departments: Department[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="School" htmlFor="pl-school" required={role === "dean" || role === "hod"}>
        <Select id="pl-school" value={schoolId} onChange={(e) => { setSchoolId(e.target.value); setDepartmentId(""); }}>
          <option value="">—</option>
          {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </Select>
      </Field>
      <Field label="Department" htmlFor="pl-dept" required={role === "hod"}>
        <Select id="pl-dept" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} disabled={!schoolId}>
          <option value="">—</option>
          {departments.filter((d) => d.school_id === schoolId).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Select>
      </Field>
    </div>
  );
}

/** Shown when email isn't configured: the admin copies the one-time link and passes it on. */
function ShareLinkDialog({ link, onClose }: { link: { title: string; email: string | null; url: string } | null; onClose: () => void }) {
  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.url);
      toast.success("Link copied");
    } catch {
      toast.error("Couldn't copy. Select the link and copy it manually.");
    }
  };
  return (
    <Dialog open={!!link} onClose={onClose} title={link?.title ?? ""} description={`Email isn't configured, so send this one-time link to ${link?.email ?? "the user"} yourself. Anyone with the link can set this account's password.`} footer={<><Button variant="ghost" onClick={onClose}>Done</Button><Button onClick={copy}><Copy /> Copy link</Button></>}>
      <Input readOnly value={link?.url ?? ""} onFocus={(e) => e.currentTarget.select()} aria-label="One-time link" className="font-mono text-xs" />
    </Dialog>
  );
}

function InviteDialog({ open, onClose, orgId, schools, departments, onDone }: { open: boolean; onClose: () => void; orgId: string; schools: School[]; departments: Department[]; onDone: (link: { title: string; email: string; url: string } | null) => void }) {
  const [email, setEmail] = React.useState("");
  const [fullName, setFullName] = React.useState("");
  const [role, setRole] = React.useState<AppRole>("faculty");
  const [schoolId, setSchoolId] = React.useState("");
  const [departmentId, setDepartmentId] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      const res = await api<{ invited: boolean; emailed: boolean; inviteLink: string | null }>("/api/admin/users", { method: "POST", json: { email, fullName, role, organizationId: orgId, schoolId: schoolId || null, departmentId: departmentId || null } });
      toast.success(!res.invited ? "Existing account added to the organization" : res.emailed ? "Invitation email sent" : "User added. Share the invitation link with them.");
      const link = res.inviteLink ? { title: "Invitation link", email, url: res.inviteLink } : null;
      setEmail("");
      setFullName("");
      onDone(link);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onClose={onClose} title="Invite user" description="New users get a one-time link to choose their password (by email when email is configured)." footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={submit} loading={busy} disabled={!email || !fullName}><UserPlus /> Invite</Button></>}>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" htmlFor="inv-name" required><Input id="inv-name" value={fullName} onChange={(e) => setFullName(e.target.value)} /></Field>
          <Field label="Email" htmlFor="inv-email" required><Input id="inv-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        </div>
        <Field label="Role" htmlFor="inv-role">
          <Select id="inv-role" value={role} onChange={(e) => setRole(e.target.value as AppRole)}>
            {ORG_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
          </Select>
        </Field>
        <PlacementFields role={role} schoolId={schoolId} setSchoolId={setSchoolId} departmentId={departmentId} setDepartmentId={setDepartmentId} schools={schools} departments={departments} />
      </div>
    </Dialog>
  );
}

function RoleDialog({ user, onClose, orgId, schools, departments, onDone }: { user: AdminUser | null; onClose: () => void; orgId: string; schools: School[]; departments: Department[]; onDone: () => void }) {
  const { user: me } = useSession();
  const [role, setRole] = React.useState<AppRole>("faculty");
  const [schoolId, setSchoolId] = React.useState("");
  const [departmentId, setDepartmentId] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const roles: AppRole[] = me.isSuperAdmin ? ["super_admin", ...ORG_ROLES] : ORG_ROLES;
  const submit = async () => {
    if (!user) return;
    setBusy(true);
    try {
      await api("/api/admin/roles", {
        method: "POST",
        json: { userId: user.id, role, organizationId: role === "super_admin" ? null : orgId, schoolId: role === "dean" ? schoolId || null : null, departmentId: role === "hod" ? departmentId || null : null },
      });
      toast.success(`${ROLE_LABELS[role]} assigned`);
      onDone();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={!!user} onClose={onClose} title={`Assign role to ${user?.full_name ?? "user"}`} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={submit} loading={busy}><ShieldPlus /> Assign</Button></>}>
      <div className="space-y-4">
        <Field label="Role" htmlFor="r-role">
          <Select id="r-role" value={role} onChange={(e) => setRole(e.target.value as AppRole)}>
            {roles.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
          </Select>
        </Field>
        {(role === "dean" || role === "hod") && <PlacementFields role={role} schoolId={schoolId} setSchoolId={setSchoolId} departmentId={departmentId} setDepartmentId={setDepartmentId} schools={schools} departments={departments} />}
      </div>
    </Dialog>
  );
}
