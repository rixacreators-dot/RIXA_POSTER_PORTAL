import { z } from "zod";

const text = (max: number) => z.string().trim().max(max);
const required = (label: string, max: number) => z.string().trim().min(1, `${label} is required`).max(max, `${label} is too long`);
const optionalText = (max: number) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), z.string().trim().max(max).nullable().optional());
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a hex colour like #1e3a8a");
const uuid = z.string().uuid();
const httpsUrl = z.string().trim().url().refine((u) => u.startsWith("https://") || u.startsWith("http://localhost"), "Must be an https URL");
const optionalUrl = z.preprocess((v) => (v === "" ? null : v), httpsUrl.nullable().optional());
/** Stored asset URLs: https (R2 public domain) or the development file store. */
const assetUrl = z.string().trim().max(2048).refine((u) => /^https:\/\/[^\s/]+\/\S*$/.test(u) || u.startsWith("http://localhost") || /^\/api\/files\/[\w./-]+$/.test(u), "Must be an https URL");
const optionalAssetUrl = z.preprocess((v) => (v === "" ? null : v), assetUrl.nullable().optional());

/* Organization hierarchy ------------------------------------------------ */

export const organizationSchema = z.object({
  name: required("Organization name", 200),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{2,80}$/, "Use 2–80 lowercase letters, numbers or dashes"),
  short_name: optionalText(60),
  logo_url: optionalAssetUrl,
  address: optionalText(500),
  website: optionalUrl,
  primary_color: hex.default("#1e3a8a"),
  secondary_color: hex.default("#7c3aed"),
  accent_color: hex.default("#f59e0b"),
  logo_position: z.enum(["top_left", "top_right", "top_center", "bottom_footer"]).default("top_left"),
  branding_locked: z.boolean().default(true),
  approval_required: z.boolean().default(false),
  contact_phone: optionalText(40),
  qr_url: optionalAssetUrl,
  header_url: optionalAssetUrl,
});
export const organizationUpdateSchema = organizationSchema.partial();

export const schoolSchema = z.object({
  organization_id: uuid,
  name: required("School name", 200),
  logo_url: optionalAssetUrl,
});
export const schoolUpdateSchema = schoolSchema.omit({ organization_id: true }).partial();

export const departmentSchema = z.object({
  school_id: uuid,
  name: required("Department name", 200),
  logo_url: optionalAssetUrl,
});
export const departmentUpdateSchema = departmentSchema.omit({ school_id: true }).partial();

/* Posters --------------------------------------------------------------- */

/** One bullet per line (or an array); blank lines are dropped. */
const highlightsField = z.preprocess(
  (v) => (typeof v === "string" ? v.split(/\r?\n/) : v),
  z.array(z.string().trim().max(90, "Keep each point under 90 characters")).transform((a) => a.filter(Boolean)).pipe(z.array(z.string()).max(6, "Use at most 6 points")),
).default([]);

export const posterContentSchema = z.object({
  posterType: z.enum(["achievement", "admission"]).default("achievement"),
  posterTitle: required("Poster title", 120),
  personName: text(120).default(""),
  personRole: z.preprocess((v) => (v === "" ? null : v), z.enum(["student", "staff"]).nullable().optional()),
  registerNumber: optionalText(40),
  designation: optionalText(160),
  achievementTitle: text(240).default(""),
  programmeTitle: optionalText(40),
  programmeSubtitle: optionalText(120),
  highlights: highlightsField,
  tagline: optionalText(80),
  academicYear: optionalText(20),
  contactPhone: optionalText(40),
  website: optionalText(120),
  achievementDescription: optionalText(1200),
  awardName: optionalText(200),
  eventName: optionalText(200),
  achievementDate: z.preprocess((v) => (v === "" ? null : v), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD").nullable().optional()),
  organizationName: required("Organization name", 200),
  schoolName: optionalText(200),
  departmentName: optionalText(200),
  additionalInfo: optionalText(500),
}).superRefine((c, ctx) => {
  const need = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
  if (c.posterType === "admission") {
    if (!c.programmeTitle) need("programmeTitle", "Programme name is required");
  } else {
    if (!c.personName) need("personName", "Person name is required");
    if (c.personRole === "student" && !c.registerNumber) need("registerNumber", "Register number is required for a student");
    if (c.personRole === "staff" && !c.designation) need("designation", "Designation is required for staff");
    if (!c.achievementTitle && !c.achievementDescription) need("achievementDescription", "Add a few lines about the appreciation");
  }
});

export const formatSchema = z
  .object({
    preset: z.enum(["instagram_portrait", "instagram_square", "instagram_story", "a4_portrait", "a4_landscape", "custom"]),
    width: z.number().int().min(320).max(6000),
    height: z.number().int().min(320).max(6000),
  })
  .refine((f) => f.width * f.height <= 12_000_000, "Canvas is too large (max 12 megapixels)");

export const styleSchema = z.enum(["auto", "luxury", "minimal", "futuristic", "cinematic", "editorial", "abstract", "corporate", "metallic_3d", "creative_experimental"]);

export const assetRefsSchema = z.object({
  personPhotos: z.array(uuid).max(4).default([]),
  achievementPhotos: z.array(uuid).max(4).default([]),
  eventPhotos: z.array(uuid).max(4).default([]),
  supportingPhotos: z.array(uuid).max(6).default([]),
  logos: z.array(uuid).max(3).default([]),
});

export const generateSchema = z.object({
  projectId: uuid.optional(),
  organizationId: uuid,
  schoolId: uuid.nullable().optional(),
  departmentId: uuid.nullable().optional(),
  content: posterContentSchema,
  style: styleSchema.default("auto"),
  format: formatSchema,
  conceptCount: z.union([z.literal(4), z.literal(6), z.literal(8)]),
  templateId: uuid.optional(),
  assets: assetRefsSchema.default({ personPhotos: [], achievementPhotos: [], eventPhotos: [], supportingPhotos: [], logos: [] }),
});
export type GenerateRequest = z.infer<typeof generateSchema>;

export const projectUpdateSchema = z.object({
  title: text(200).min(2).optional(),
  selected_design_id: uuid.nullable().optional(),
  is_official: z.boolean().optional(),
  status: z.enum(["draft", "generated", "published"]).optional(),
});

/* Layers ---------------------------------------------------------------- */

const safeSrc = assetUrl;

const gradient = z.object({
  type: z.enum(["linear", "radial"]),
  colors: z.array(z.string().max(40)).min(1).max(8),
  angle: z.number().optional(),
  stops: z.array(z.number().min(0).max(1)).max(8).optional(),
});
const fill = z.union([z.string().max(40), gradient]);
const num = z.number().finite();
const shadow = z.object({ color: z.string().max(40), blur: num, offsetX: num, offsetY: num }).optional();
const geometry = { left: num, top: num, angle: num.optional(), opacity: z.number().min(0).max(1).optional(), visible: z.boolean().optional() };

const layerBase = { id: z.string().max(64), name: z.string().max(120), role: z.string().max(40).optional(), locked: z.boolean().optional() };

export const layerSchema = z.discriminatedUnion("type", [
  z.object({ ...layerBase, type: z.literal("background"), props: z.object({ fill, imageUrl: safeSrc.nullable().optional(), overlay: fill.nullable().optional(), overlayOpacity: z.number().min(0).max(1).optional() }) }),
  z.object({
    ...layerBase,
    type: z.literal("shape"),
    props: z.object({
      ...geometry,
      shape: z.enum(["rect", "circle", "ellipse", "polygon", "line", "ring", "triangle"]),
      width: num, height: num, fill: fill.optional(), stroke: z.string().max(40).optional(), strokeWidth: num.optional(), rx: num.optional(),
      points: z.array(z.object({ x: num, y: num })).max(200).optional(), shadow,
    }),
  }),
  z.object({
    ...layerBase,
    type: z.literal("text"),
    props: z.object({
      ...geometry,
      text: z.string().max(4000), width: num, maxHeight: num.optional(), fontFamily: z.string().max(80), fontSize: z.number().min(4).max(2000),
      fontWeight: z.union([z.number(), z.enum(["normal", "bold"])]).optional(), fontStyle: z.enum(["normal", "italic"]).optional(), fill,
      textAlign: z.enum(["left", "center", "right", "justify"]).optional(), lineHeight: num.optional(), charSpacing: num.optional(), uppercase: z.boolean().optional(),
      shadow, backgroundColor: z.string().max(40).optional(),
    }),
  }),
  z.object({
    ...layerBase,
    type: z.literal("image"),
    props: z.object({
      ...geometry,
      src: safeSrc, width: num, height: num, fit: z.enum(["cover", "contain"]), align: z.enum(["left", "center", "right"]).optional(),
      clip: z.enum(["rect", "rounded", "circle", "arch", "hexagon"]).optional(), radius: num.optional(), borderColor: z.string().max(40).optional(), borderWidth: num.optional(),
      crop: z.object({ x: num, y: num, w: num, h: num }).nullable().optional(), shadow,
    }),
  }),
]);

export const designSaveSchema = z.object({
  layers: z.array(layerSchema).min(1).max(800),
  expectedVersion: z.number().int().optional(),
});

/* Approvals ------------------------------------------------------------- */

export const submitSchema = z.object({ designId: uuid.optional(), note: optionalText(2000) });
export const decisionSchema = z.object({ note: optionalText(2000), markOfficial: z.boolean().optional() });
export const rejectSchema = z.object({ note: required("A reason", 2000), requestChanges: z.boolean().default(true) });
export const commentSchema = z.object({ body: required("Comment", 4000), isRevisionRequest: z.boolean().default(false) });

/* Admin ----------------------------------------------------------------- */

export const roleAssignSchema = z
  .object({
    userId: uuid,
    role: z.enum(["super_admin", "university_admin", "dean", "hod", "faculty", "designer"]),
    organizationId: uuid.nullable().optional(),
    schoolId: uuid.nullable().optional(),
    departmentId: uuid.nullable().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.role === "super_admin" && v.organizationId) ctx.addIssue({ code: "custom", message: "Super administrator is a global role", path: ["organizationId"] });
    if (v.role !== "super_admin" && !v.organizationId) ctx.addIssue({ code: "custom", message: "Choose an organization", path: ["organizationId"] });
    if (v.role === "dean" && !v.schoolId) ctx.addIssue({ code: "custom", message: "A dean must be assigned to a school", path: ["schoolId"] });
    if (v.role === "hod" && !v.departmentId) ctx.addIssue({ code: "custom", message: "An HOD must be assigned to a department", path: ["departmentId"] });
  });

export const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  fullName: required("Full name", 120),
  organizationId: uuid,
  schoolId: uuid.nullable().optional(),
  departmentId: uuid.nullable().optional(),
  role: z.enum(["university_admin", "dean", "hod", "faculty", "designer"]).default("faculty"),
});

export const memberUpdateSchema = z.object({
  isActive: z.boolean().optional(),
  schoolId: uuid.nullable().optional(),
  departmentId: uuid.nullable().optional(),
  organizationId: uuid,
});

export const aiSettingsSchema = z.object({
  organization_id: uuid.nullable(),
  llm_provider: z.enum(["auto", "anthropic", "openai", "none"]),
  llm_model: optionalText(80),
  image_provider: z.enum(["auto", "openai", "stability", "cloudflare", "none"]),
  image_model: optionalText(80),
  force_demo_mode: z.boolean(),
  max_concepts: z.union([z.literal(4), z.literal(6), z.literal(8)]),
  monthly_budget_usd: z.number().min(0).max(1_000_000).nullable().optional(),
  generations_per_hour: z.number().int().min(1).max(1000),
});

export const themeUpdateSchema = z.object({ is_active: z.boolean() });

export const templateSchema = z.object({
  organization_id: uuid.nullable(),
  name: required("Template name", 120),
  description: optionalText(500),
  theme_key: z.string().max(60),
  layout_key: z.string().max(60),
  typography_key: z.string().max(60).optional(),
  format: formatSchema,
  layers: z.array(layerSchema).max(800).default([]),
  is_active: z.boolean().default(true),
});

export const profileSchema = z.object({
  full_name: required("Full name", 120),
  designation: optionalText(160),
  default_organization_id: uuid.nullable().optional(),
});

/* Authentication -------------------------------------------------------- */

const email = z.string().trim().toLowerCase().email("Enter a valid email address").max(254);
const password = z.string().min(8, "Use at least 8 characters").max(200, "Password is too long");

export const signupSchema = z.object({ fullName: required("Full name", 120), email, password });
export const loginSchema = z.object({ email, password: z.string().min(1, "Enter your password").max(200) });
export const forgotPasswordSchema = z.object({ email });
export const setPasswordSchema = z.object({ token: z.string().min(20).max(100), password });
export const changePasswordSchema = z.object({ currentPassword: z.string().min(1, "Enter your current password").max(200), newPassword: password });
