"use client";

import { ArrowLeft, CheckCircle2, Eye, Globe, MessageSquare, RefreshCw, Send, Star, Trash2, XCircle } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { ConceptGrid, type ConceptSummary } from "@/components/poster/concept-grid";
import { PageHeader } from "@/components/shell/app-shell";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { EmptyState, ErrorState, Notice, Skeleton } from "@/components/ui/feedback";
import { Field, Switch, Textarea } from "@/components/ui/input";
import { useApi } from "@/hooks/use-api";
import { api } from "@/lib/api/client";
import { cn, timeAgo } from "@/utils/cn";

type Detail = {
  project: {
    id: string; title: string; status: string; created_by: string; created_at: string; selected_design_id: string | null; is_official: boolean; category: string | null;
    organization: { id: string; name: string; approval_required: boolean } | null; school: { name: string } | null; department: { name: string } | null;
  };
  content: Record<string, string | string[] | null> | null;
  designs: (ConceptSummary & { generation_id: string; created_at: string; download_count: number })[];
  latestGeneration: { status: string; warnings: string[]; mode: string; cost_usd: number; error: string | null } | null;
  approvals: { id: string; status: string; requested_by: string; reviewer_id: string | null; note: string | null; decision_note: string | null; created_at: string; decided_at: string | null }[];
  comments: { id: string; author_id: string; body: string; is_revision_request: boolean; created_at: string }[];
  people: Record<string, string>;
  permissions: { canReview: boolean; canEdit: boolean; canDelete: boolean; isOwner: boolean };
};

const CONTENT_FIELDS: [string, string][] = [
  ["programme_title", "Programme"], ["programme_subtitle", "Specialisation"], ["person_name", "Person"], ["register_number", "Register number"], ["designation", "Designation"], ["achievement_title", "Achievement"], ["award_name", "Award"], ["event_name", "Event"],
  ["achievement_date", "Date"], ["school_name", "School"], ["department_name", "Department"], ["achievement_description", "Appreciation details"], ["highlights", "Highlights"], ["tagline", "Tagline"], ["academic_year", "Academic year"],
  ["contact_phone", "Contact phone"], ["website", "Website"], ["additional_info", "Additional information"],
];

export default function ProjectDetailPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const router = useRouter();
  const { data, error, loading, reload } = useApi<Detail>(`/api/posters/${projectId}`, [projectId]);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [dialog, setDialog] = React.useState<"submit" | "approve" | "reject" | "delete" | null>(null);
  const [note, setNote] = React.useState("");
  const [markOfficial, setMarkOfficial] = React.useState(false);
  const [comment, setComment] = React.useState("");
  const [generationFilter, setGenerationFilter] = React.useState<"latest" | "all">("latest");

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading || !data) return <div className="space-y-4"><Skeleton className="h-10 w-80" /><Skeleton className="h-[480px] w-full rounded-2xl" /></div>;

  const { project, permissions } = data;
  const latestGen = data.designs[0]?.generation_id;
  const designs = generationFilter === "latest" ? data.designs.filter((d) => d.generation_id === latestGen).sort((a, b) => a.concept_index - b.concept_index) : data.designs;
  const generationsCount = new Set(data.designs.map((d) => d.generation_id)).size;
  const selected = project.selected_design_id;
  const s = project.status;

  const run = async (key: string, fn: () => Promise<unknown>, success: string) => {
    setBusy(key);
    try {
      await fn();
      toast.success(success);
      setDialog(null);
      setNote("");
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const select = (designId: string) => run("select", () => api(`/api/posters/${project.id}`, { method: "PUT", json: { selected_design_id: designId } }), "Design selected");
  const submit = () => run("submit", () => api(`/api/posters/${project.id}/submit`, { method: "POST", json: { designId: selected ?? undefined, note: note || undefined } }), "Submitted for review");
  const startReview = () => run("review", () => api(`/api/posters/${project.id}/review`, { method: "POST", json: {} }), "Review started");
  const approve = () => run("approve", () => api(`/api/posters/${project.id}/approve`, { method: "POST", json: { note: note || undefined, markOfficial } }), "Poster approved");
  const reject = () => run("reject", () => api(`/api/posters/${project.id}/reject`, { method: "POST", json: { note, requestChanges: true } }), "Changes requested");
  const publish = () => run("publish", () => api(`/api/posters/${project.id}`, { method: "PUT", json: { status: "published" } }), "Poster published");
  const toggleOfficial = () => run("official", () => api(`/api/posters/${project.id}`, { method: "PUT", json: { is_official: !project.is_official } }), project.is_official ? "Official mark removed" : "Marked as official design");
  const remove = async () => {
    setBusy("delete");
    try {
      await api(`/api/posters/${project.id}`, { method: "DELETE" });
      toast.success("Poster deleted");
      router.push("/gallery");
    } catch (e) {
      toast.error((e as Error).message);
      setBusy(null);
    }
  };
  const postComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!comment.trim()) return;
    run("comment", () => api(`/api/posters/${project.id}/comments`, { method: "POST", json: { body: comment.trim(), isRevisionRequest: false } }).then(() => setComment("")), "Comment posted");
  };

  const canSubmit = permissions.isOwner && ["generated", "rejected", "draft"].includes(s) && data.designs.length > 0;
  const canPublish = (permissions.isOwner || permissions.canReview) && (s === "approved" || (!project.organization?.approval_required && s === "generated"));

  return (
    <>
      <Link href="/gallery" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Gallery</Link>
      <PageHeader
        eyebrow={[project.organization?.name, project.school?.name, project.department?.name].filter(Boolean).join(" · ")}
        title={project.title}
        actions={
          <>
            <StatusBadge status={s} />
            {project.is_official && <Badge tone="dark"><Star className="h-3 w-3" /> Official</Badge>}
            {permissions.isOwner && <Link href={`/create-poster?project=${project.id}`} className={buttonVariants({ variant: "secondary", size: "sm" })}><RefreshCw /> Regenerate</Link>}
            {canSubmit && <Button size="sm" onClick={() => setDialog("submit")} disabled={!selected}><Send /> Submit for review</Button>}
            {permissions.canReview && s === "submitted" && <Button size="sm" variant="secondary" onClick={startReview} loading={busy === "review"}><Eye /> Start review</Button>}
            {permissions.canReview && ["submitted", "under_review"].includes(s) && (
              <>
                <Button size="sm" variant="danger" onClick={() => setDialog("reject")}><XCircle /> Request changes</Button>
                <Button size="sm" onClick={() => { setMarkOfficial(false); setDialog("approve"); }}><CheckCircle2 /> Approve</Button>
              </>
            )}
            {canPublish && <Button size="sm" variant="dark" onClick={publish} loading={busy === "publish"}><Globe /> Publish</Button>}
            {permissions.canReview && ["approved", "published"].includes(s) && <Button size="sm" variant="secondary" onClick={toggleOfficial} loading={busy === "official"}><Star /> {project.is_official ? "Unmark official" : "Mark official"}</Button>}
            {permissions.canDelete && <Button size="sm" variant="ghost" onClick={() => setDialog("delete")} aria-label="Delete poster"><Trash2 /></Button>}
          </>
        }
      />

      {canSubmit && !selected && <Notice tone="info" className="mb-6">Select the concept you want to submit, then send it for review.</Notice>}
      {data.latestGeneration?.mode === "demo" && <Notice tone="warning" title="Demo mode" className="mb-6">These concepts were made by the procedural design engine without AI providers. Configure AI keys in Administration → AI settings for AI-generated artwork and briefs.</Notice>}
      {data.latestGeneration?.status === "failed" && <Notice tone="danger" title="The last generation failed" className="mb-6">{data.latestGeneration.error ?? "Unknown error."} You can regenerate.</Notice>}
      {!!data.latestGeneration?.warnings?.length && (
        <Notice tone="warning" title="Generation notes" className="mb-6">
          <ul className="list-disc space-y-0.5 pl-4">{data.latestGeneration.warnings.slice(0, 8).map((w, i) => <li key={i}>{w}</li>)}</ul>
        </Notice>
      )}

      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-display text-lg font-bold">Concepts</h2>
        {generationsCount > 1 && (
          <div className="flex gap-1 rounded-xl bg-surface p-1 shadow-card">
            {(["latest", "all"] as const).map((f) => (
              <button key={f} onClick={() => setGenerationFilter(f)} className={cn("rounded-lg px-3 py-1 text-xs font-semibold", generationFilter === f ? "bg-royal-100 text-royal-700" : "text-muted")}>{f === "latest" ? "Latest generation" : `All (${generationsCount} runs)`}</button>
            ))}
          </div>
        )}
      </div>
      {designs.length ? (
        <ConceptGrid designs={designs} selectedId={selected} onSelect={permissions.isOwner || permissions.canReview ? select : undefined} />
      ) : (
        <EmptyState title="No concepts yet" description="Generation may still be running, or it failed. Regenerate to try again." action={permissions.isOwner ? <Link href={`/create-poster?project=${project.id}`} className={buttonVariants({ size: "sm" })}><RefreshCw /> Regenerate</Link> : undefined} />
      )}

      <div className="mt-8 grid gap-6 xl:grid-cols-3">
        <Card>
          <CardHeader title="Poster details" description="Exactly what was entered. The design engine never adds facts." />
          <CardBody>
            <dl className="space-y-3 text-sm">
              {CONTENT_FIELDS.filter(([k]) => { const v = data.content?.[k]; return Array.isArray(v) ? v.length > 0 : !!v; }).map(([k, label]) => (
                <div key={k}>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-subtle">{label}</dt>
                  <dd className="mt-0.5 whitespace-pre-line">{[data.content![k]].flat().join("\n")}</dd>
                </div>
              ))}
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-subtle">Created by</dt>
                <dd className="mt-0.5">{data.people[project.created_by] ?? "User"} · {timeAgo(project.created_at)}</dd>
              </div>
            </dl>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Approval history" />
          <CardBody>
            {data.approvals.length === 0 ? (
              <p className="text-sm text-muted">{project.organization?.approval_required ? "Not submitted yet. Your organization requires approval before publishing." : "Approval is optional in your organization."}</p>
            ) : (
              <ol className="space-y-4">
                {data.approvals.map((a) => (
                  <li key={a.id} className="rounded-xl border border-border p-3 text-sm">
                    <div className="flex items-center justify-between gap-2"><StatusBadge status={a.status} /><span className="text-xs text-subtle">{timeAgo(a.created_at)}</span></div>
                    <p className="mt-2 text-muted">Requested by <span className="font-medium text-foreground">{data.people[a.requested_by] ?? "User"}</span>{a.note ? `: “${a.note}”` : ""}</p>
                    {a.reviewer_id && <p className="mt-1 text-muted">Reviewer <span className="font-medium text-foreground">{data.people[a.reviewer_id] ?? "User"}</span>{a.decision_note ? `: “${a.decision_note}”` : ""}</p>}
                  </li>
                ))}
              </ol>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Comments" description="Feedback between the creator and reviewers" />
          <CardBody>
            <ol className="mb-4 max-h-80 space-y-3 overflow-y-auto">
              {data.comments.length === 0 && <li className="text-sm text-muted">No comments yet.</li>}
              {data.comments.map((c) => (
                <li key={c.id} className={cn("rounded-xl p-3 text-sm", c.is_revision_request ? "bg-amber-50 ring-1 ring-amber-200" : "bg-background")}>
                  <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold">{data.people[c.author_id] ?? "User"}</span>
                    <span className="text-subtle">{c.is_revision_request && <span className="mr-2 font-semibold text-amber-700">Revision request</span>}{timeAgo(c.created_at)}</span>
                  </div>
                  <p className="whitespace-pre-line">{c.body}</p>
                </li>
              ))}
            </ol>
            <form onSubmit={postComment} className="space-y-2">
              <Textarea aria-label="Write a comment" placeholder="Write a comment…" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={4000} className="min-h-20" />
              <Button type="submit" size="sm" variant="secondary" loading={busy === "comment"} disabled={!comment.trim()}><MessageSquare /> Comment</Button>
            </form>
          </CardBody>
        </Card>
      </div>

      <Dialog open={dialog === "submit"} onClose={() => setDialog(null)} title="Submit for review" description="Reviewers in your school or department will be able to approve it or request changes." footer={<><Button variant="ghost" onClick={() => setDialog(null)}>Cancel</Button><Button onClick={submit} loading={busy === "submit"}><Send /> Submit</Button></>}>
        <Field label="Note for the reviewer (optional)" htmlFor="submit-note"><Textarea id="submit-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} /></Field>
      </Dialog>
      <Dialog open={dialog === "approve"} onClose={() => setDialog(null)} title="Approve poster" footer={<><Button variant="ghost" onClick={() => setDialog(null)}>Cancel</Button><Button onClick={approve} loading={busy === "approve"}><CheckCircle2 /> Approve</Button></>}>
        <div className="space-y-4">
          <Field label="Note (optional)" htmlFor="approve-note"><Textarea id="approve-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} /></Field>
          <Switch checked={markOfficial} onChange={setMarkOfficial} label="Mark as the official design" />
        </div>
      </Dialog>
      <Dialog open={dialog === "reject"} onClose={() => setDialog(null)} title="Request changes" description="The creator will see your reason and can revise and resubmit." footer={<><Button variant="ghost" onClick={() => setDialog(null)}>Cancel</Button><Button variant="danger" onClick={reject} loading={busy === "reject"} disabled={note.trim().length < 2}><XCircle /> Request changes</Button></>}>
        <Field label="Reason" htmlFor="reject-note" required><Textarea id="reject-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} /></Field>
      </Dialog>
      <ConfirmDialog open={dialog === "delete"} onClose={() => setDialog(null)} onConfirm={remove} loading={busy === "delete"} danger title="Delete this poster?" description="All concepts, layers, comments and approval history for this poster will be permanently deleted." confirmLabel="Delete poster" />
    </>
  );
}
