"use client";

import { Building2, ChevronRight, ImagePlus, Pencil, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { useSession } from "@/components/shell/session-provider";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/input";
import { useApi } from "@/hooks/use-api";
import { api, uploadAsset } from "@/lib/api/client";
import { canManageOrganization } from "@/lib/auth/permissions";
import { SCHOOL_OPTIONS, departmentOptionsFor } from "@/lib/constants/schools";
import type { Department, School } from "@/types/database";
import { cn, slugify } from "@/utils/cn";

export function pickImage(accept = "image/png,image/jpeg,image/webp,image/svg+xml") {
  return new Promise<File | null>((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.click();
  });
}

export function HierarchyPanel() {
  const { user, organizations, activeOrgId, setActiveOrgId } = useSession();
  const router = useRouter();
  const [creating, setCreating] = React.useState(false);
  const canManage = activeOrgId ? canManageOrganization(user, activeOrgId) : false;

  return (
    <div className="grid gap-6 xl:grid-cols-3">
      <Card>
        <CardHeader title="Organizations" action={user.isSuperAdmin && <Button size="sm" onClick={() => setCreating(true)}><Plus /> New</Button>} />
        <CardBody>
          {organizations.length === 0 ? (
            <EmptyState icon={Building2} title="No organizations yet" description={user.isSuperAdmin ? "Create the first university to get started." : undefined} />
          ) : (
            <ul className="space-y-1">
              {organizations.map((o) => (
                <li key={o.id}>
                  <button onClick={() => setActiveOrgId(o.id)} className={cn("flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition", o.id === activeOrgId ? "bg-royal-100 text-royal-700" : "hover:bg-background")}>
                    {o.logo_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={o.logo_url} alt="" className="h-8 w-8 rounded-lg bg-white object-contain p-0.5 ring-1 ring-border" />
                    ) : (
                      <span className="grid h-8 w-8 place-items-center rounded-lg text-xs font-bold text-white" style={{ background: o.primary_color }}>{o.name.slice(0, 2).toUpperCase()}</span>
                    )}
                    <span className="min-w-0 flex-1 truncate font-medium">{o.name}</span>
                    <ChevronRight className="h-4 w-4 opacity-40" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      <div className="xl:col-span-2">{activeOrgId ? <Schools key={activeOrgId} orgId={activeOrgId} canManage={canManage} /> : null}</div>

      <CreateOrgDialog
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(id) => {
          setCreating(false);
          setActiveOrgId(id);
          router.refresh();
        }}
      />
    </div>
  );
}

function CreateOrgDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const [name, setName] = React.useState("");
  const [slug, setSlug] = React.useState("");
  const [shortName, setShortName] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      const org = await api<{ id: string }>("/api/organizations", { method: "POST", json: { name, slug: slug || slugify(name), short_name: shortName } });
      toast.success("Organization created. Add schools, departments and branding next.");
      setName("");
      setSlug("");
      setShortName("");
      onCreated(org.id);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onClose={onClose} title="New organization" description="A university or institution. Branding can be configured after creation." footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={submit} loading={busy} disabled={name.trim().length < 2}>Create</Button></>}>
      <div className="space-y-4">
        <Field label="Name" htmlFor="org-name" required><Input id="org-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Hindustan Institute of Technology and Science" /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Short name" htmlFor="org-short"><Input id="org-short" value={shortName} onChange={(e) => setShortName(e.target.value)} placeholder="e.g. HITS" /></Field>
          <Field label="URL slug" htmlFor="org-slug" hint={`Default: ${slugify(name) || "—"}`}><Input id="org-slug" value={slug} onChange={(e) => setSlug(e.target.value)} /></Field>
        </div>
      </div>
    </Dialog>
  );
}

function Schools({ orgId, canManage }: { orgId: string; canManage: boolean }) {
  const schools = useApi<School[]>(`/api/schools?organizationId=${orgId}`, [orgId]);
  const departments = useApi<Department[]>(`/api/departments?organizationId=${orgId}`, [orgId]);
  const [selected, setSelected] = React.useState<string | null>(null);
  const [edit, setEdit] = React.useState<{ kind: "school" | "department"; id?: string; name: string } | null>(null);
  const [del, setDel] = React.useState<{ kind: "school" | "department"; id: string; name: string } | null>(null);
  const [busy, setBusy] = React.useState(false);

  const school = schools.data?.find((s) => s.id === selected) ?? schools.data?.[0] ?? null;
  const existingSchools = new Set((schools.data ?? []).map((s) => s.name.trim().toLowerCase()));
  const remainingSchools = SCHOOL_OPTIONS.filter((n) => !existingSchools.has(n.toLowerCase()));
  const [customSchool, setCustomSchool] = React.useState(false);
  const isSchoolForm = edit?.kind === "school";
  // Department presets exist only for some schools (see src/lib/constants/schools.ts).
  const deptGroups = departmentOptionsFor(school?.name);
  const existingDepts = new Set((departments.data ?? []).filter((d) => d.school_id === school?.id).map((d) => d.name.trim().toLowerCase()));
  const allPresetDepts = deptGroups?.flatMap((g) => g.departments) ?? [];
  const remainingDepts = allPresetDepts.filter((n) => !existingDepts.has(n.toLowerCase()));
  const isDeptPresetForm = edit?.kind === "department" && !!deptGroups;
  const openAddDepartment = () => {
    setCustomSchool(!!deptGroups && remainingDepts.length === 0);
    setEdit({ kind: "department", name: deptGroups ? remainingDepts[0] ?? "" : "" });
  };
  const openRenameDepartment = (id: string, name: string) => {
    setCustomSchool(!!deptGroups && !allPresetDepts.includes(name));
    setEdit({ kind: "department", id, name });
  };
  const addAllDepartments = async () => {
    if (!school) return;
    setBusy(true);
    let added = 0;
    try {
      for (const name of remainingDepts) {
        await api("/api/departments", { method: "POST", json: { school_id: school.id, name } });
        added += 1;
      }
      toast.success(`${added} department${added === 1 ? "" : "s"} added`);
      setEdit(null);
    } catch (e) {
      toast.error(`${added} added, then: ${(e as Error).message}`);
    } finally {
      setBusy(false);
      reload();
    }
  };
  const openAddSchool = () => {
    setCustomSchool(remainingSchools.length === 0);
    setEdit({ kind: "school", name: remainingSchools[0] ?? "" });
  };
  const openRenameSchool = (id: string, name: string) => {
    setCustomSchool(!(SCHOOL_OPTIONS as readonly string[]).includes(name));
    setEdit({ kind: "school", id, name });
  };

  const addAllSchools = async () => {
    setBusy(true);
    let added = 0;
    try {
      for (const name of remainingSchools) {
        await api("/api/schools", { method: "POST", json: { organization_id: orgId, name } });
        added += 1;
      }
      toast.success(`${added} school${added === 1 ? "" : "s"} added`);
      setEdit(null);
    } catch (e) {
      toast.error(`${added} added, then: ${(e as Error).message}`);
    } finally {
      setBusy(false);
      reload();
    }
  };
  const depts = (departments.data ?? []).filter((d) => d.school_id === school?.id);

  const reload = () => {
    schools.reload();
    departments.reload();
  };

  const save = async () => {
    if (!edit) return;
    setBusy(true);
    try {
      const base = edit.kind === "school" ? "/api/schools" : "/api/departments";
      if (edit.id) await api(`${base}/${edit.id}`, { method: "PUT", json: { name: edit.name } });
      else await api(base, { method: "POST", json: edit.kind === "school" ? { organization_id: orgId, name: edit.name } : { school_id: school!.id, name: edit.name } });
      toast.success(edit.id ? "Saved" : `${edit.kind === "school" ? "School" : "Department"} added`);
      setEdit(null);
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!del) return;
    setBusy(true);
    try {
      await api(`/api/${del.kind === "school" ? "schools" : "departments"}/${del.id}`, { method: "DELETE" });
      toast.success("Deleted");
      setDel(null);
      if (del.id === selected) setSelected(null);
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const uploadLogo = async (kind: "school" | "department", id: string) => {
    const file = await pickImage();
    if (!file) return;
    const t = toast.loading("Uploading logo…");
    try {
      const asset = await uploadAsset(file, orgId, "logo");
      await api(`/api/${kind === "school" ? "schools" : "departments"}/${id}`, { method: "PUT", json: { logo_url: asset.public_url } });
      toast.success("Logo updated", { id: t });
      reload();
    } catch (e) {
      toast.error((e as Error).message, { id: t });
    }
  };

  if (schools.error) return <ErrorState message={schools.error} onRetry={reload} />;

  const Row = ({ kind, item, active, onClick }: { kind: "school" | "department"; item: { id: string; name: string; logo_url: string | null }; active?: boolean; onClick?: () => void }) => (
    <li className={cn("group flex items-center gap-2 rounded-xl px-2 py-1.5 text-sm", active ? "bg-royal-100 text-royal-700" : "hover:bg-background")}>
      <button onClick={onClick} className="flex min-w-0 flex-1 items-center gap-2 py-1 text-left" disabled={!onClick}>
        {item.logo_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.logo_url} alt="" className="h-7 w-7 rounded-md bg-white object-contain ring-1 ring-border" />
        ) : (
          <span className="grid h-7 w-7 place-items-center rounded-md bg-background text-[10px] font-bold text-subtle ring-1 ring-border">{item.name.slice(0, 2).toUpperCase()}</span>
        )}
        <span className="truncate font-medium">{item.name}</span>
      </button>
      {canManage && (
        <span className="flex shrink-0 gap-0.5 opacity-60 group-hover:opacity-100">
          <IconBtn label={`Upload logo for ${item.name}`} onClick={() => uploadLogo(kind, item.id)}><ImagePlus /></IconBtn>
          <IconBtn label={`Rename ${item.name}`} onClick={() => (kind === "school" ? openRenameSchool(item.id, item.name) : openRenameDepartment(item.id, item.name))}><Pencil /></IconBtn>
          <IconBtn label={`Delete ${item.name}`} onClick={() => setDel({ kind, id: item.id, name: item.name })}><Trash2 /></IconBtn>
        </span>
      )}
    </li>
  );

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Card>
        <CardHeader title="Schools" action={canManage && <Button size="sm" variant="secondary" onClick={openAddSchool}><Plus /> Add</Button>} />
        <CardBody>
          {schools.loading ? <Skeleton className="h-40 w-full" /> : schools.data?.length ? (
            <ul className="space-y-1">{schools.data.map((s) => <Row key={s.id} kind="school" item={s} active={s.id === school?.id} onClick={() => setSelected(s.id)} />)}</ul>
          ) : <EmptyState title="No schools yet" description="Use Add to pick a school from the list." />}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title={school ? `Departments · ${school.name}` : "Departments"} action={canManage && school && <Button size="sm" variant="secondary" onClick={openAddDepartment}><Plus /> Add</Button>} />
        <CardBody>
          {departments.loading ? <Skeleton className="h-40 w-full" /> : !school ? <p className="text-sm text-muted">Add a school first.</p> : depts.length ? (
            <ul className="space-y-1">{depts.map((d) => <Row key={d.id} kind="department" item={d} />)}</ul>
          ) : <EmptyState title="No departments yet" />}
        </CardBody>
      </Card>

      <Dialog
        open={!!edit}
        onClose={() => setEdit(null)}
        title={`${edit?.id ? "Rename" : "Add"} ${edit?.kind ?? ""}`}
        footer={
          <>
            {isSchoolForm && !edit?.id && remainingSchools.length > 1 && (
              <Button variant="secondary" className="mr-auto" onClick={addAllSchools} loading={busy}>Add all {remainingSchools.length}</Button>
            )}
            {isDeptPresetForm && !edit?.id && remainingDepts.length > 1 && (
              <Button variant="secondary" className="mr-auto" onClick={addAllDepartments} loading={busy}>Add all {remainingDepts.length}</Button>
            )}
            <Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button>
            <Button onClick={save} loading={busy} disabled={!edit?.name.trim()}>Save</Button>
          </>
        }
      >
        {isSchoolForm ? (
          <div className="space-y-4">
            <Field label="School" htmlFor="h-school" required>
              <Select
                id="h-school"
                value={customSchool ? "__other" : edit?.name ?? ""}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === "__other") {
                    setCustomSchool(true);
                    setEdit((x) => x && { ...x, name: "" });
                  } else {
                    setCustomSchool(false);
                    setEdit((x) => x && { ...x, name: v });
                  }
                }}
              >
                {(edit?.id ? SCHOOL_OPTIONS.filter((n) => n === edit.name || !existingSchools.has(n.toLowerCase())) : remainingSchools).map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
                <option value="__other">Other…</option>
              </Select>
            </Field>
            {customSchool && (
              <Field label="School name" htmlFor="h-name" required>
                <Input id="h-name" value={edit?.name ?? ""} onChange={(e) => setEdit((x) => x && { ...x, name: e.target.value })} autoFocus placeholder="Type the school name" />
              </Field>
            )}
          </div>
        ) : isDeptPresetForm && deptGroups ? (
          <div className="space-y-4">
            <Field label={`Department · ${school?.name ?? ""}`} htmlFor="h-dept" required>
              <Select
                id="h-dept"
                value={customSchool ? "__other" : edit?.name ?? ""}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === "__other") {
                    setCustomSchool(true);
                    setEdit((x) => x && { ...x, name: "" });
                  } else {
                    setCustomSchool(false);
                    setEdit((x) => x && { ...x, name: v });
                  }
                }}
              >
                {deptGroups.map((g) => {
                  const items = g.departments.filter((n) => n === edit?.name || !existingDepts.has(n.toLowerCase()));
                  return items.length ? (
                    <optgroup key={g.label} label={g.label}>
                      {items.map((n) => <option key={n} value={n}>{n}</option>)}
                    </optgroup>
                  ) : null;
                })}
                <option value="__other">Other…</option>
              </Select>
            </Field>
            {customSchool && (
              <Field label="Department name" htmlFor="h-name" required>
                <Input id="h-name" value={edit?.name ?? ""} onChange={(e) => setEdit((x) => x && { ...x, name: e.target.value })} autoFocus placeholder="Type the department name" />
              </Field>
            )}
          </div>
        ) : (
          <Field label="Name" htmlFor="h-name" required><Input id="h-name" value={edit?.name ?? ""} onChange={(e) => setEdit((x) => x && { ...x, name: e.target.value })} autoFocus /></Field>
        )}
      </Dialog>
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} onConfirm={remove} loading={busy} danger title={`Delete ${del?.name}?`} description={del?.kind === "school" ? "Its departments are deleted too. Posters keep their content but lose the link." : "Posters keep their content but lose the link to this department."} confirmLabel="Delete" />
    </div>
  );
}

export function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} title={label} aria-label={label} className="grid h-7 w-7 place-items-center rounded-md text-subtle hover:bg-white hover:text-foreground [&_svg]:h-3.5 [&_svg]:w-3.5">
      {children}
    </button>
  );
}
