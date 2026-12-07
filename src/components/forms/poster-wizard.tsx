"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Brain, Building2, Check, FileText, LayoutTemplate, Palette, RefreshCw, Sparkles, Wand2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { ConceptGrid, type ConceptSummary } from "@/components/poster/concept-grid";
import { GenerationProgress } from "@/components/poster/generation-progress";
import { useSession } from "@/components/shell/session-provider";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, Notice } from "@/components/ui/feedback";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { api } from "@/lib/api/client";
import { canAccessAdmin } from "@/lib/auth/permissions";
import { posterContentSchema } from "@/lib/validation/schemas";
import { CATEGORIES, DEFAULT_FORMAT, FORMATS, STYLE_OPTIONS } from "@/modules/poster-engine/catalog";
import type { Department, PosterContentRow, School } from "@/types/database";
import type { DesignBrief, FormatPreset, StylePreference } from "@/types/poster";
import { cn } from "@/utils/cn";
import { ImageUploader, type UploadedImage } from "./image-uploader";

type Content = {
  posterType: "achievement" | "admission";
  posterTitle: string;
  personName: string;
  personRole: "student" | "staff";
  registerNumber: string;
  designation: string;
  achievementTitle: string;
  achievementDescription: string;
  awardName: string;
  eventName: string;
  achievementDate: string;
  organizationName: string;
  schoolName: string;
  departmentName: string;
  additionalInfo: string;
  programmeTitle: string;
  programmeSubtitle: string;
  /** one highlight per line */
  highlights: string;
  tagline: string;
  academicYear: string;
  contactPhone: string;
  website: string;
};

const ADMISSION_TITLE = "Admissions Open";
const ACHIEVEMENT_TITLE = "Congratulations";

function nextAcademicYear() {
  const now = new Date();
  const start = now.getMonth() >= 6 ? now.getFullYear() + 1 : now.getFullYear();
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

const EMPTY: Content = {
  posterType: "achievement",
  posterTitle: ACHIEVEMENT_TITLE,
  personName: "",
  personRole: "staff",
  registerNumber: "",
  designation: "",
  achievementTitle: "",
  achievementDescription: "",
  awardName: "",
  eventName: "",
  achievementDate: "",
  organizationName: "",
  schoolName: "",
  departmentName: "",
  additionalInfo: "",
  programmeTitle: "",
  programmeSubtitle: "",
  highlights: "",
  tagline: "",
  academicYear: "",
  contactPhone: "",
  website: "",
};

type Uploads = Record<"personPhotos" | "achievementPhotos" | "eventPhotos" | "supportingPhotos" | "logos", UploadedImage[]>;
const EMPTY_UPLOADS: Uploads = { personPhotos: [], achievementPhotos: [], eventPhotos: [], supportingPhotos: [], logos: [] };

type Job = { id: string; status: string; progress: number; stage: string; mode: "ai" | "demo"; warnings: string[]; error: string | null; cost_usd: number };

const STEPS = [
  { label: "Organization", icon: Building2 },
  { label: "Poster details", icon: FileText },
  { label: "Design preferences", icon: Palette },
  { label: "Generate", icon: Wand2 },
];

export function PosterWizard() {
  const { user, organizations, activeOrgId } = useSession();
  const router = useRouter();
  const params = useSearchParams();
  const projectParam = params.get("project");
  const templateParam = params.get("template");

  const [step, setStep] = React.useState(0);
  const [direction, setDirection] = React.useState(1);
  const [orgId, setOrgId] = React.useState<string>(activeOrgId ?? organizations[0]?.id ?? "");
  const [schoolId, setSchoolId] = React.useState("");
  const [departmentId, setDepartmentId] = React.useState("");
  const [schools, setSchools] = React.useState<School[]>([]);
  const [departments, setDepartments] = React.useState<Department[]>([]);
  const [loadingSchools, setLoadingSchools] = React.useState(false);
  const [loadingDepts, setLoadingDepts] = React.useState(false);

  const [content, setContent] = React.useState<Content>(EMPTY);
  const [errors, setErrors] = React.useState<Partial<Record<keyof Content, string>>>({});
  const [uploads, setUploads] = React.useState<Uploads>(EMPTY_UPLOADS);

  const [style, setStyle] = React.useState<StylePreference>("auto");
  const [preset, setPreset] = React.useState<FormatPreset>(DEFAULT_FORMAT.preset);
  const [custom, setCustom] = React.useState({ width: 1080, height: 1350 });
  const [conceptCount, setConceptCount] = React.useState<4 | 6 | 8>(4);
  const [brief, setBrief] = React.useState<{ brief: DesignBrief; mode: string; warnings: string[] } | null>(null);
  const [briefLoading, setBriefLoading] = React.useState(false);

  const [projectId, setProjectId] = React.useState<string | null>(projectParam);
  const [job, setJob] = React.useState<Job | null>(null);
  const [designs, setDesigns] = React.useState<ConceptSummary[]>([]);
  const [submitting, setSubmitting] = React.useState(false);

  const org = organizations.find((o) => o.id === orgId) ?? null;

  /* ---------------- prefill from an existing project (regenerate) ---------------- */
  React.useEffect(() => {
    if (!projectParam) return;
    api<{ project: { organization_id: string; school_id: string | null; department_id: string | null; style_preference: string; format: { preset: FormatPreset; width: number; height: number }; concept_count: number }; content: PosterContentRow | null }>(`/api/posters/${projectParam}`)
      .then(({ project, content: c }) => {
        setOrgId(project.organization_id);
        setSchoolId(project.school_id ?? "");
        setDepartmentId(project.department_id ?? "");
        setStyle(project.style_preference as StylePreference);
        setPreset(project.format.preset);
        if (project.format.preset === "custom") setCustom({ width: project.format.width, height: project.format.height });
        setConceptCount(([4, 6, 8].includes(project.concept_count) ? project.concept_count : 4) as 4 | 6 | 8);
        if (c)
          setContent({
            posterTitle: c.poster_title, personName: c.person_name ?? "", personRole: c.person_role ?? "staff", registerNumber: c.register_number ?? "", designation: c.designation ?? "", achievementTitle: c.achievement_title ?? "",
            achievementDescription: c.achievement_description ?? "", awardName: c.award_name ?? "", eventName: c.event_name ?? "",
            achievementDate: c.achievement_date ?? "", organizationName: c.organization_name, schoolName: c.school_name ?? "",
            departmentName: c.department_name ?? "", additionalInfo: c.additional_info ?? "",
            posterType: c.poster_type ?? "achievement", programmeTitle: c.programme_title ?? "", programmeSubtitle: c.programme_subtitle ?? "",
            highlights: (c.highlights ?? []).join("\n"), tagline: c.tagline ?? "", academicYear: c.academic_year ?? "",
            contactPhone: c.contact_phone ?? "", website: c.website ?? "",
          });
        toast.info("Loaded the existing poster. Re-upload photographs to include them in new concepts.");
      })
      .catch((e: Error) => toast.error(e.message));
  }, [projectParam]);

  /* ---------------- cascading, database-driven dropdowns ---------------- */
  React.useEffect(() => {
    if (!orgId) return;
    let cancelled = false;
    setLoadingSchools(true);
    api<School[]>(`/api/schools?organizationId=${orgId}`)
      .then((d) => !cancelled && setSchools(d))
      .catch((e: Error) => toast.error(e.message))
      .finally(() => !cancelled && setLoadingSchools(false));
    return () => {
      cancelled = true;
    };
  }, [orgId]);

  React.useEffect(() => {
    if (!schoolId) {
      setDepartments([]);
      return;
    }
    let cancelled = false;
    setLoadingDepts(true);
    api<Department[]>(`/api/departments?schoolId=${schoolId}`)
      .then((d) => !cancelled && setDepartments(d))
      .catch((e: Error) => toast.error(e.message))
      .finally(() => !cancelled && setLoadingDepts(false));
    return () => {
      cancelled = true;
    };
  }, [schoolId]);

  // keep the typeset institution names in sync with the hierarchy (still editable)
  React.useEffect(() => {
    setContent((c) => ({
      ...c,
      organizationName: org?.name ?? c.organizationName,
      schoolName: schools.find((s) => s.id === schoolId)?.name ?? (schoolId ? c.schoolName : ""),
      departmentName: departments.find((d) => d.id === departmentId)?.name ?? (departmentId ? c.departmentName : ""),
    }));
  }, [org?.name, schoolId, departmentId, schools, departments]);

  // contact details default to the organization's (still editable per poster)
  React.useEffect(() => {
    setContent((c) => ({
      ...c,
      contactPhone: c.contactPhone || org?.contact_phone || "",
      website: c.website || (org?.website ?? "").replace(/^https?:\/\//, "").replace(/\/$/, ""),
    }));
  }, [org?.contact_phone, org?.website]);

  const setPosterType = (posterType: Content["posterType"]) => {
    setContent((c) => ({
      ...c,
      posterType,
      posterTitle:
        posterType === "admission" && (!c.posterTitle || c.posterTitle === ACHIEVEMENT_TITLE) ? ADMISSION_TITLE
        : posterType === "achievement" && (!c.posterTitle || c.posterTitle === ADMISSION_TITLE) ? ACHIEVEMENT_TITLE
        : c.posterTitle,
      academicYear: posterType === "admission" && !c.academicYear ? nextAcademicYear() : c.academicYear,
    }));
    setErrors({});
  };

  const format = preset === "custom" ? { preset, ...custom } : { preset, width: FORMATS[preset].width, height: FORMATS[preset].height };

  /* ---------------- validation ---------------- */
  const validateContent = () => {
    const result = posterContentSchema.safeParse(content);
    if (result.success) {
      setErrors({});
      return true;
    }
    const next: Partial<Record<keyof Content, string>> = {};
    for (const issue of result.error.issues) next[issue.path[0] as keyof Content] ??= issue.message;
    setErrors(next);
    toast.error("Please fix the highlighted fields.");
    return false;
  };

  const canLeave = (s: number) => {
    if (s === 0) {
      if (!orgId) {
        toast.error("Select an organization.");
        return false;
      }
      return true;
    }
    if (s === 1) return validateContent();
    if (s === 2) {
      if (preset === "custom" && (custom.width < 320 || custom.height < 320 || custom.width > 6000 || custom.height > 6000)) {
        toast.error("Custom dimensions must be between 320 and 6000 px.");
        return false;
      }
      return true;
    }
    return true;
  };

  const go = (to: number) => {
    if (to > step && !canLeave(step)) return;
    setDirection(to > step ? 1 : -1);
    setStep(to);
  };

  /* ---------------- AI brief preview ---------------- */
  const previewBrief = async () => {
    if (!validateContent()) return;
    setBriefLoading(true);
    try {
      setBrief(await api("/api/ai/design-brief", { method: "POST", json: { organizationId: orgId, content } }));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBriefLoading(false);
    }
  };

  /* ---------------- generate + poll ---------------- */
  const pollRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  React.useEffect(() => () => {
    if (pollRef.current) clearTimeout(pollRef.current);
  }, []);

  const poll = React.useCallback((generationId: string) => {
    const tick = async () => {
      try {
        const res = await api<{ job: Job; designs: ConceptSummary[] }>(`/api/generations/${generationId}`);
        setJob(res.job);
        if (res.job.status === "succeeded" || res.job.status === "partial") {
          setDesigns(res.designs);
          if (res.job.status === "partial") toast.warning("Concepts are ready, with warnings. See the notes below.");
          else toast.success(`${res.designs.length} unique concepts are ready.`);
          return;
        }
        if (res.job.status === "failed") {
          toast.error(res.job.error ?? "Generation failed.");
          return;
        }
      } catch (e) {
        toast.error((e as Error).message);
      }
      pollRef.current = setTimeout(tick, 1500);
    };
    tick();
  }, []);

  const generate = async () => {
    if (!canLeave(1) || !canLeave(2)) return;
    setSubmitting(true);
    setDesigns([]);
    try {
      const ids = (k: keyof Uploads) => uploads[k].map((u) => u.id);
      const res = await api<{ projectId: string; generationId: string; mode: "ai" | "demo" }>("/api/posters/generate", {
        method: "POST",
        json: {
          projectId: projectId ?? undefined,
          organizationId: orgId,
          schoolId: schoolId || null,
          departmentId: departmentId || null,
          content,
          style,
          format,
          conceptCount,
          templateId: templateParam ?? undefined,
          assets: { personPhotos: ids("personPhotos"), achievementPhotos: ids("achievementPhotos"), eventPhotos: ids("eventPhotos"), supportingPhotos: ids("supportingPhotos"), logos: ids("logos") },
        },
      });
      setProjectId(res.projectId);
      setJob({ id: res.generationId, status: "queued", progress: 0, stage: "Queued", mode: res.mode, warnings: [], error: null, cost_usd: 0 });
      if (!projectParam) router.replace(`/create-poster?project=${res.projectId}`, { scroll: false });
      poll(res.generationId);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const set = (key: keyof Content) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setContent((c) => ({ ...c, [key]: e.target.value }));
    if (errors[key]) setErrors((x) => ({ ...x, [key]: undefined }));
  };

  if (organizations.length === 0) {
    return (
      <EmptyState
        icon={Building2}
        title="You are not part of an organization yet"
        description="Ask your university administrator to add you to your organization, or (as a super administrator) create one in Administration."
        action={canAccessAdmin(user) ? <Link href="/admin?tab=organizations" className={buttonVariants()}>Open administration</Link> : undefined}
      />
    );
  }

  const running = job && (job.status === "queued" || job.status === "running");
  const admission = content.posterType === "admission";

  return (
    <div className="space-y-8">
      {/* stepper */}
      <ol className="grid grid-cols-4 gap-2" aria-label="Wizard steps">
        {STEPS.map((s, i) => {
          const done = i < step;
          const current = i === step;
          return (
            <li key={s.label}>
              <button
                type="button"
                onClick={() => (i < step || (i === step + 1 && !running) ? go(i) : undefined)}
                disabled={Boolean(running)}
                className={cn("flex w-full items-center gap-3 rounded-2xl border px-3 py-3 text-left transition", current ? "border-royal-500 bg-surface shadow-lift" : done ? "border-emerald-300/60 bg-emerald-50/50" : "border-border bg-surface/60")}
                aria-current={current ? "step" : undefined}
              >
                <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl", current ? "bg-gradient-to-br from-royal-600 to-violet-600 text-white" : done ? "bg-emerald-500 text-white" : "bg-background text-muted")}>
                  {done ? <Check className="h-4 w-4" /> : <s.icon className="h-4 w-4" />}
                </span>
                <span className="hidden min-w-0 sm:block">
                  <span className="block text-[11px] font-semibold uppercase tracking-wider text-subtle">Step {i + 1}</span>
                  <span className="block truncate text-sm font-semibold">{s.label}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      {templateParam && <Notice tone="info" title="Starting from a template">The first concept follows the selected template; the others explore distinct directions.</Notice>}

      <AnimatePresence mode="wait" custom={direction}>
        <motion.div key={step} custom={direction} initial={{ opacity: 0, x: direction * 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: direction * -40 }} transition={{ duration: 0.25, ease: "easeOut" }}>
          {step === 0 && (
            <Card>
              <CardHeader title="Where is this achievement from?" description="Lists come from your organization's records. Selecting a school loads its departments." />
              <CardBody className="grid gap-5 md:grid-cols-3">
                <Field label="Organization" htmlFor="org" required>
                  <Select id="org" value={orgId} onChange={(e) => { setOrgId(e.target.value); setSchoolId(""); setDepartmentId(""); }}>
                    {organizations.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                  </Select>
                </Field>
                <Field label="School" htmlFor="school" hint={loadingSchools ? "Loading schools…" : schools.length === 0 ? "No schools configured yet" : undefined}>
                  <Select id="school" value={schoolId} disabled={loadingSchools || schools.length === 0} onChange={(e) => { setSchoolId(e.target.value); setDepartmentId(""); }}>
                    <option value="">— Organization level —</option>
                    {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </Select>
                </Field>
                <Field label="Department" htmlFor="dept" hint={loadingDepts ? "Loading departments…" : schoolId && departments.length === 0 ? "No departments in this school" : undefined}>
                  <Select id="dept" value={departmentId} disabled={!schoolId || loadingDepts || departments.length === 0} onChange={(e) => setDepartmentId(e.target.value)}>
                    <option value="">— School level —</option>
                    {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </Select>
                </Field>
                {org && (
                  <div className="md:col-span-3">
                    <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-border bg-background/60 p-4">
                      {org.logo_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={org.logo_url} alt={`${org.name} logo`} className="h-12 w-auto max-w-[140px] object-contain" />
                      ) : (
                        <span className="grid h-12 w-12 place-items-center rounded-xl bg-royal-100 text-royal-700"><Building2 className="h-5 w-5" /></span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">{org.name}</p>
                        <p className="text-xs text-muted">Official branding {org.branding_locked ? "is locked" : "is editable"} · logo position: {org.logo_position.replace("_", " ")}</p>
                      </div>
                      <div className="flex gap-1.5">
                        {[org.primary_color, org.secondary_color, org.accent_color].map((c) => <span key={c} className="h-7 w-7 rounded-lg ring-1 ring-black/5" style={{ background: c }} title={c} />)}
                      </div>
                    </div>
                  </div>
                )}
              </CardBody>
            </Card>
          )}

          {step === 1 && (
            <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
              <Card>
                <CardHeader
                  title={admission ? "Programme details" : "Appreciation information"}
                  description="Typeset exactly as entered — the AI never changes names, programmes, awards or dates."
                />
                <CardBody className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <p className="mb-1.5 text-sm font-medium">Poster type</p>
                    <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Poster type">
                      {([
                        ["admission", "Admission", "Programme, career highlights, admissions open"],
                        ["achievement", "Achievement", "Award, appreciation, congratulations"],
                      ] as const).map(([value, label, hint]) => (
                        <button
                          key={value}
                          type="button"
                          role="radio"
                          aria-checked={content.posterType === value}
                          onClick={() => setPosterType(value)}
                          className={cn(
                            "rounded-xl border p-3 text-left transition",
                            content.posterType === value ? "border-royal-500 bg-royal-50 ring-2 ring-royal-500/30 dark:bg-royal-500/10" : "border-border hover:border-royal-300",
                          )}
                        >
                          <span className="block text-sm font-semibold">{label}</span>
                          <span className="block text-xs text-muted">{hint}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {admission ? (
                    <>
                      <Field label="Programme name" htmlFor="programmeTitle" required error={errors.programmeTitle} hint="Shown very large, e.g. BBA">
                        <Input id="programmeTitle" value={content.programmeTitle} onChange={set("programmeTitle")} aria-invalid={!!errors.programmeTitle} maxLength={40} placeholder="BBA" />
                      </Field>
                      <Field label="Specialisation" htmlFor="programmeSubtitle" error={errors.programmeSubtitle}>
                        <Input id="programmeSubtitle" value={content.programmeSubtitle} onChange={set("programmeSubtitle")} maxLength={120} placeholder="Logistics" />
                      </Field>
                      <Field label="Headline" htmlFor="posterTitle" required error={errors.posterTitle} hint="Footer call to action; the last word is the big one">
                        <Input id="posterTitle" value={content.posterTitle} onChange={set("posterTitle")} aria-invalid={!!errors.posterTitle} maxLength={120} placeholder={ADMISSION_TITLE} />
                      </Field>
                      <Field label="Academic year" htmlFor="academicYear" error={errors.academicYear}>
                        <Input id="academicYear" value={content.academicYear} onChange={set("academicYear")} maxLength={20} placeholder="2027-28" />
                      </Field>
                    </>
                  ) : (
                    <>
                      <Field label="Poster title" htmlFor="posterTitle" required error={errors.posterTitle} hint="Shown above the name">
                        <Input id="posterTitle" value={content.posterTitle} onChange={set("posterTitle")} aria-invalid={!!errors.posterTitle} maxLength={120} />
                      </Field>
                      <Field label="Person name" htmlFor="personName" required error={errors.personName}>
                        <Input id="personName" value={content.personName} onChange={set("personName")} aria-invalid={!!errors.personName} maxLength={120} placeholder="Mr. Vignesh M" />
                      </Field>
                      <div className="sm:col-span-2">
                        <p className="mb-1.5 text-sm font-medium">Student or staff <span className="text-danger-600">*</span></p>
                        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Student or staff">
                          {([["student", "Student"], ["staff", "Staff"]] as const).map(([value, label]) => (
                            <button
                              key={value}
                              type="button"
                              role="radio"
                              aria-checked={content.personRole === value}
                              onClick={() => setContent((c) => ({ ...c, personRole: value }))}
                              className={cn(
                                "rounded-xl border px-3 py-2.5 text-sm font-semibold transition",
                                content.personRole === value ? "border-royal-500 bg-royal-50 ring-2 ring-royal-500/30 dark:bg-royal-500/10" : "border-border hover:border-royal-300",
                              )}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>
                      {content.personRole === "student" ? (
                        <Field label="Register number" htmlFor="registerNumber" required error={errors.registerNumber}>
                          <Input id="registerNumber" value={content.registerNumber} onChange={set("registerNumber")} aria-invalid={!!errors.registerNumber} maxLength={40} placeholder="22BCS101" />
                        </Field>
                      ) : (
                        <Field label="Designation" htmlFor="designation" required error={errors.designation}>
                          <Input id="designation" value={content.designation} onChange={set("designation")} aria-invalid={!!errors.designation} maxLength={160} placeholder="Associate Professor" />
                        </Field>
                      )}
                      <Field label="Date" htmlFor="achievementDate" error={errors.achievementDate}>
                        <Input id="achievementDate" type="date" value={content.achievementDate} onChange={set("achievementDate")} />
                      </Field>
                      <Field
                        label="Appreciation details"
                        htmlFor="achievementDescription"
                        required
                        error={errors.achievementDescription}
                        hint={`A few lines about the achievement; each line becomes a point on the poster · ${content.achievementDescription.length}/600`}
                        className="sm:col-span-2"
                      >
                        <Textarea
                          id="achievementDescription"
                          rows={4}
                          value={content.achievementDescription}
                          onChange={set("achievementDescription")}
                          aria-invalid={!!errors.achievementDescription}
                          maxLength={600}
                          placeholder={"Won First Prize in the National Hackathon 2026\nTeam lead for the AI healthcare project"}
                        />
                      </Field>
                    </>
                  )}

                  {admission && (
                    <>
                    <Field
                      label={admission ? "Career highlights" : "Highlights (optional)"}
                      htmlFor="highlights"
                      error={errors.highlights}
                      hint={admission ? "One per line, up to 6 — e.g. job roles or programme features" : "One per line, up to 6. Leave empty to use the achievement, award, event and date"}
                      className="sm:col-span-2"
                    >
                      <Textarea
                        id="highlights"
                        rows={4}
                        value={content.highlights}
                        onChange={set("highlights")}
                        placeholder={admission ? "Logistics Coordinator\nSupply Chain Executive\nWarehouse Operations Executive\nProcurement Executive" : "Best Paper Award\nIEEE International Conference"}
                      />
                    </Field>
                    <Field label="Tagline (optional)" htmlFor="tagline" error={errors.tagline} hint="Two-tone line beside the photo; leave empty to let the AI suggest one" className="sm:col-span-2">
                      <Input id="tagline" value={content.tagline} onChange={set("tagline")} maxLength={80} placeholder={admission ? "Keep the Global Economy Moving" : "Inspiring Excellence in Research"} />
                    </Field>
                    <Field label="Contact phone" htmlFor="contactPhone" error={errors.contactPhone}>
                      <Input id="contactPhone" value={content.contactPhone} onChange={set("contactPhone")} maxLength={40} placeholder="+91 844 844 8909" />
                    </Field>
                    <Field label="Website" htmlFor="website" error={errors.website} hint="A QR code is made from it unless Branding has a QR image">
                      <Input id="website" value={content.website} onChange={set("website")} maxLength={120} placeholder="www.university.edu.in" />
                    </Field>
                    <Field label="Organization name" htmlFor="organizationName" required error={errors.organizationName}>
                      <Input id="organizationName" value={content.organizationName} onChange={set("organizationName")} maxLength={200} />
                    </Field>
                    <Field label="School name" htmlFor="schoolName">
                      <Input id="schoolName" value={content.schoolName} onChange={set("schoolName")} maxLength={200} />
                    </Field>
                    <Field label="Department name" htmlFor="departmentName">
                      <Input id="departmentName" value={content.departmentName} onChange={set("departmentName")} maxLength={200} />
                    </Field>
                    <Field label="Additional information" htmlFor="additionalInfo" error={errors.additionalInfo}>
                      <Input id="additionalInfo" value={content.additionalInfo} onChange={set("additionalInfo")} maxLength={500} />
                    </Field>
                    </>
                  )}
                </CardBody>
              </Card>
              <Card>
                <CardHeader title="Photograph (optional)" description="A person photo or an event photo. Photos are placed as-is and faces are never altered. The official logo is added automatically." />
                <CardBody className="space-y-5">
                  <ImageUploader label="Person photograph" kind="person_photo" organizationId={orgId} value={uploads.personPhotos} onChange={(v) => setUploads((u) => ({ ...u, personPhotos: v }))} max={1} hint="A clear, front-facing portrait works best." />
                  <ImageUploader label="Event photograph" kind="event_photo" organizationId={orgId} value={uploads.eventPhotos} onChange={(v) => setUploads((u) => ({ ...u, eventPhotos: v }))} max={1} />
                  <p className="text-xs text-muted">Add a person photo or an event photo. If you add both, the person photo is used.</p>
                </CardBody>
              </Card>
            </div>
          )}

          {step === 2 && (
            <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
              <Card>
                <CardHeader title="Visual style" description="AI Auto Select picks a coherent direction per concept from the achievement category." />
                <CardBody className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-5">
                  {STYLE_OPTIONS.map((o) => (
                    <button
                      key={o.value}
                      type="button"
                      onClick={() => setStyle(o.value)}
                      aria-pressed={style === o.value}
                      className={cn("group relative rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 hover:shadow-lift", style === o.value ? "border-royal-500 bg-gradient-to-br from-royal-100/70 to-violet-100/70 ring-4 ring-royal-500/10" : "border-border bg-surface")}
                    >
                      {o.value === "auto" ? <Sparkles className="mb-3 h-5 w-5 text-violet-600" /> : <Palette className="mb-3 h-5 w-5 text-royal-600" />}
                      <p className="text-sm font-semibold">{o.label}</p>
                      <p className="mt-0.5 text-xs text-muted">{o.hint}</p>
                      {style === o.value && <Check className="absolute right-3 top-3 h-4 w-4 text-royal-600" />}
                    </button>
                  ))}
                </CardBody>
              </Card>
              <div className="space-y-6">
                <Card>
                  <CardHeader title="Format" />
                  <CardBody className="space-y-4">
                    <Field label="Poster size" htmlFor="format">
                      <Select id="format" value={preset} onChange={(e) => setPreset(e.target.value as FormatPreset)}>
                        {Object.entries(FORMATS).map(([k, f]) => <option key={k} value={k}>{f.label}</option>)}
                        <option value="custom">Custom dimensions</option>
                      </Select>
                    </Field>
                    {preset === "custom" && (
                      <div className="grid grid-cols-2 gap-3">
                        <Field label="Width (px)" htmlFor="cw"><Input id="cw" type="number" min={320} max={6000} value={custom.width} onChange={(e) => setCustom((c) => ({ ...c, width: Number(e.target.value) }))} /></Field>
                        <Field label="Height (px)" htmlFor="ch"><Input id="ch" type="number" min={320} max={6000} value={custom.height} onChange={(e) => setCustom((c) => ({ ...c, height: Number(e.target.value) }))} /></Field>
                      </div>
                    )}
                    <div>
                      <p className="mb-1.5 text-[13px] font-semibold text-foreground/85">Concepts to generate</p>
                      <div className="grid grid-cols-3 gap-2">
                        {([4, 6, 8] as const).map((n) => (
                          <button key={n} type="button" onClick={() => setConceptCount(n)} aria-pressed={conceptCount === n} className={cn("rounded-xl border py-2.5 text-sm font-semibold transition", conceptCount === n ? "border-royal-500 bg-royal-100/70 text-royal-700" : "border-border bg-surface text-muted hover:border-royal-400/60")}>
                            {n} concepts
                          </button>
                        ))}
                      </div>
                    </div>
                  </CardBody>
                </Card>
                <Card>
                  <CardHeader title="AI design brief" description="Optional preview of how the engine reads this achievement." action={<Button variant="secondary" size="sm" onClick={previewBrief} loading={briefLoading}><Brain /> Preview</Button>} />
                  <CardBody>
                    {brief ? (
                      <div className="space-y-3 text-sm">
                        <div className="flex flex-wrap gap-2">
                          <Badge tone="violet">{CATEGORIES[brief.brief.category]?.label}</Badge>
                          <Badge tone={brief.brief.source === "llm" ? "blue" : "neutral"}>{brief.brief.source === "llm" ? `LLM · ${brief.brief.provider}` : brief.mode === "demo" ? "Rule engine (demo mode)" : "Rule engine (LLM fallback)"}</Badge>
                        </div>
                        <p><span className="font-semibold">Kicker:</span> {brief.brief.kicker}</p>
                        <p><span className="font-semibold">Tone:</span> {brief.brief.tone}</p>
                        {brief.brief.appreciationLine && <p className="italic text-muted">“{brief.brief.appreciationLine}”</p>}
                        <p className="text-xs text-muted"><span className="font-semibold">Motifs:</span> {brief.brief.motifs.join(", ")}</p>
                        {brief.warnings.map((w) => <Notice key={w} tone="warning">{w}</Notice>)}
                      </div>
                    ) : (
                      <p className="text-sm text-muted">The brief identifies the category, tone and visual motifs. Factual text is never rewritten.</p>
                    )}
                  </CardBody>
                </Card>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-6">
              {!job && (
                <Card className="overflow-hidden">
                  <div className="grid gap-0 lg:grid-cols-[1fr_auto]">
                    <CardBody className="space-y-3">
                      <h2 className="font-display text-xl font-bold">Ready to generate {conceptCount} unique concepts</h2>
                      <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
                        {admission ? (
                          <>
                            <div><dt className="text-subtle">Programme</dt><dd className="font-medium">{[content.programmeTitle, content.programmeSubtitle].filter(Boolean).join(" ")}</dd></div>
                            <div><dt className="text-subtle">Headline</dt><dd className="font-medium">{[content.posterTitle, content.academicYear].filter(Boolean).join(" ")}</dd></div>
                          </>
                        ) : (
                          <>
                            <div><dt className="text-subtle">Person</dt><dd className="font-medium">{content.personName}</dd></div>
                            <div><dt className="text-subtle">{content.personRole === "student" ? "Register number" : "Designation"}</dt><dd className="font-medium">{content.personRole === "student" ? content.registerNumber : content.designation}</dd></div>
                          </>
                        )}
                        <div><dt className="text-subtle">Style</dt><dd className="font-medium">{STYLE_OPTIONS.find((s) => s.value === style)?.label}</dd></div>
                        <div><dt className="text-subtle">Format</dt><dd className="font-medium">{format.width} × {format.height} px</dd></div>
                        <div><dt className="text-subtle">Photographs</dt><dd className="font-medium">{uploads.personPhotos.length + uploads.achievementPhotos.length + uploads.eventPhotos.length || "None"}</dd></div>
                        <div><dt className="text-subtle">Organization</dt><dd className="font-medium">{content.organizationName}</dd></div>
                      </dl>
                    </CardBody>
                    <div className="flex items-center justify-center bg-gradient-to-br from-navy-900 to-violet-900 p-8">
                      <Button size="lg" onClick={generate} loading={submitting}><Sparkles /> Generate concepts</Button>
                    </div>
                  </div>
                </Card>
              )}

              {job && (running || job.status === "failed") && <GenerationProgress progress={job.progress} stage={job.stage} mode={job.mode} status={job.status} />}

              {job?.status === "failed" && (
                <Notice tone="danger" title="The generation did not complete">
                  {job.error ?? "Unknown error."} Nothing was presented as successful. You can safely try again.
                  <div className="mt-3"><Button variant="secondary" size="sm" onClick={generate} loading={submitting}><RefreshCw /> Try again</Button></div>
                </Notice>
              )}

              {designs.length > 0 && job && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-xl font-bold">Your concepts</h2>
                      <p className="text-sm text-muted">
                        {job.mode === "demo" ? "Demo mode: no AI provider is configured, so artwork is procedural. Layouts, typography and colour directions are fully generated." : "Each concept uses a different theme, composition and typography."}
                        {job.cost_usd > 0 && ` Estimated AI cost: $${Number(job.cost_usd).toFixed(3)}.`}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button variant="secondary" onClick={generate} loading={submitting}><RefreshCw /> Generate new concepts</Button>
                      {projectId && <Link href={`/gallery/${projectId}`} className={buttonVariants()}><LayoutTemplate /> Open project</Link>}
                    </div>
                  </div>
                  {job.warnings.length > 0 && (
                    <Notice tone="warning" title="Generation notes">
                      <ul className="list-disc space-y-1 pl-5">{job.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
                    </Notice>
                  )}
                  <ConceptGrid designs={designs} />
                </div>
              )}
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {!running && (
        <div className="flex items-center justify-between">
          <Button variant="ghost" onClick={() => go(step - 1)} disabled={step === 0}><ArrowLeft /> Back</Button>
          {step < 3 && <Button onClick={() => go(step + 1)}>Continue <ArrowRight /></Button>}
        </div>
      )}
    </div>
  );
}
