import type { PosterFormat } from "./poster";

export type AppRole = "super_admin" | "university_admin" | "dean" | "hod" | "faculty" | "designer";
export type PosterStatus = "draft" | "generated" | "submitted" | "under_review" | "approved" | "rejected" | "published";
export type GenerationStatus = "queued" | "running" | "succeeded" | "partial" | "failed";
export type ApprovalStatus = "pending" | "under_review" | "approved" | "rejected" | "changes_requested";

export const ROLE_LABELS: Record<AppRole, string> = {
  super_admin: "Super Administrator",
  university_admin: "University Administrator",
  dean: "Dean",
  hod: "HOD",
  faculty: "Faculty / Staff",
  designer: "Designer / Creative Team",
};

export const STATUS_LABELS: Record<PosterStatus, string> = {
  draft: "Draft",
  generated: "Generated",
  submitted: "Submitted",
  under_review: "Under Review",
  approved: "Approved",
  rejected: "Rejected",
  published: "Published",
};

export type Organization = {
  id: string;
  name: string;
  slug: string;
  short_name: string | null;
  logo_url: string | null;
  address: string | null;
  website: string | null;
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  logo_position: "top_left" | "top_right" | "top_center" | "bottom_footer";
  branding_locked: boolean;
  approval_required: boolean;
  contact_phone: string | null;
  qr_url: string | null;
  header_url: string | null;
  created_at: string;
  updated_at: string;
};

export type School = { id: string; organization_id: string; name: string; logo_url: string | null; created_at: string };
export type Department = { id: string; organization_id: string; school_id: string; name: string; logo_url: string | null; created_at: string };

export type Profile = {
  id: string;
  email: string | null;
  full_name: string | null;
  designation: string | null;
  avatar_url: string | null;
  default_organization_id: string | null;
  is_active: boolean;
};

export type UserRoleRow = {
  id: string;
  user_id: string;
  role: AppRole;
  organization_id: string | null;
  school_id: string | null;
  department_id: string | null;
};

export type MembershipRow = {
  id: string;
  organization_id: string;
  user_id: string;
  school_id: string | null;
  department_id: string | null;
};

export type PosterProject = {
  id: string;
  organization_id: string;
  school_id: string | null;
  department_id: string | null;
  created_by: string;
  title: string;
  status: PosterStatus;
  category: string | null;
  style_preference: string;
  format: PosterFormat;
  concept_count: number;
  selected_design_id: string | null;
  is_official: boolean;
  created_at: string;
  updated_at: string;
};

export type PosterContentRow = {
  id: string;
  project_id: string;
  poster_title: string;
  person_name: string | null;
  designation: string | null;
  achievement_title: string | null;
  achievement_description: string | null;
  award_name: string | null;
  event_name: string | null;
  achievement_date: string | null;
  organization_name: string;
  school_name: string | null;
  department_name: string | null;
  additional_info: string | null;
  poster_type: "achievement" | "admission";
  person_role: "student" | "staff" | null;
  register_number: string | null;
  programme_title: string | null;
  programme_subtitle: string | null;
  highlights: string[];
  tagline: string | null;
  academic_year: string | null;
  contact_phone: string | null;
  website: string | null;
};

export type PosterGeneration = {
  id: string;
  project_id: string;
  organization_id: string;
  requested_by: string;
  status: GenerationStatus;
  progress: number;
  stage: string;
  concept_count: number;
  mode: "ai" | "demo";
  llm_provider: string | null;
  image_provider: string | null;
  category: string | null;
  error: string | null;
  warnings: string[];
  usage: Record<string, number>;
  cost_usd: number;
  created_at: string;
  completed_at: string | null;
};

export type PosterDesignRow = {
  id: string;
  project_id: string;
  generation_id: string | null;
  organization_id: string;
  concept_index: number;
  name: string;
  design_spec: Record<string, unknown>;
  signature: string;
  width: number;
  height: number;
  background_url: string | null;
  artwork_source: "ai" | "procedural" | "procedural_fallback" | "demo" | "uploaded";
  thumbnail_url: string | null;
  version: number;
  download_count: number;
  created_at: string;
  updated_at: string;
};

export type PosterLayerRow = {
  id: string;
  design_id: string;
  organization_id: string;
  layer_order: number;
  type: "background" | "shape" | "text" | "image";
  name: string;
  role: string | null;
  props: Record<string, unknown>;
  locked: boolean;
};

export type ApprovalRequest = {
  id: string;
  project_id: string;
  organization_id: string;
  design_id: string | null;
  requested_by: string;
  reviewer_id: string | null;
  status: ApprovalStatus;
  decision_note: string | null;
  decided_at: string | null;
  created_at: string;
};

export type ApprovalComment = {
  id: string;
  approval_request_id: string | null;
  project_id: string;
  organization_id: string;
  author_id: string;
  body: string;
  is_revision_request: boolean;
  created_at: string;
};
