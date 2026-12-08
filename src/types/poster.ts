/**
 * Renderer-agnostic poster document model.
 * The same layer list is rendered by the Fabric preview, the editor and the exporter,
 * and is persisted row-per-layer in `poster_layers`.
 */

export type GradientSpec = {
  type: "linear" | "radial";
  colors: string[];
  /** degrees, linear only (0 = left→right, 90 = top→bottom) */
  angle?: number;
  /** 0..1 stop positions; defaults to evenly spaced */
  stops?: number[];
};

export type Fill = string | GradientSpec;

export type ShadowSpec = { color: string; blur: number; offsetX: number; offsetY: number };

export type BaseLayerProps = {
  left: number;
  top: number;
  angle?: number;
  opacity?: number;
  visible?: boolean;
};

export type BackgroundProps = {
  fill: Fill;
  imageUrl?: string | null;
  /** translucent wash over the image to protect text legibility */
  overlay?: Fill | null;
  overlayOpacity?: number;
};

export type ShapeKind = "rect" | "circle" | "ellipse" | "polygon" | "line" | "ring" | "triangle";

export type ShapeProps = BaseLayerProps & {
  shape: ShapeKind;
  width: number;
  height: number;
  fill?: Fill;
  stroke?: string;
  strokeWidth?: number;
  rx?: number;
  /** polygon points relative to left/top */
  points?: { x: number; y: number }[];
  shadow?: ShadowSpec;
};

export type TextProps = BaseLayerProps & {
  text: string;
  width: number;
  /** the composer's vertical budget; the renderer shrinks font size to fit */
  maxHeight?: number;
  fontFamily: string;
  fontSize: number;
  fontWeight?: number | "normal" | "bold";
  fontStyle?: "normal" | "italic";
  fill: Fill;
  textAlign?: "left" | "center" | "right" | "justify";
  lineHeight?: number;
  /** fabric units: 1/1000 em */
  charSpacing?: number;
  uppercase?: boolean;
  shadow?: ShadowSpec;
  backgroundColor?: string;
};

export type ImageClip = "rect" | "rounded" | "circle" | "arch" | "hexagon";

export type ImageProps = BaseLayerProps & {
  src: string;
  width: number;
  height: number;
  /** cover = crop to fill (photos); contain = never crop/distort (logos) */
  fit: "cover" | "contain";
  /** horizontal alignment of a contained image inside its box */
  align?: "left" | "center" | "right";
  clip?: ImageClip;
  radius?: number;
  borderColor?: string;
  borderWidth?: number;
  /** crop window in source pixels, set by the editor's crop tool */
  crop?: { x: number; y: number; w: number; h: number } | null;
  shadow?: ShadowSpec;
};

export type LayerRole =
  | "background"
  | "decoration"
  | "official_logo"
  | "school_logo"
  | "department_logo"
  | "person_photo"
  | "supporting_photo"
  | "kicker"
  | "poster_title"
  | "person_name"
  | "designation"
  | "achievement_title"
  | "achievement_description"
  | "award"
  | "event"
  | "date"
  | "organization_name"
  | "school_department"
  | "additional_info"
  | "appreciation_line"
  | "watermark"
  | "programme_title"
  | "highlights"
  | "tagline"
  | "qr_code"
  | "contact"
  | "cta";

type LayerCommon = {
  id: string;
  name: string;
  role?: LayerRole;
  locked?: boolean;
};

export type PosterLayer =
  | (LayerCommon & { type: "background"; props: BackgroundProps })
  | (LayerCommon & { type: "shape"; props: ShapeProps })
  | (LayerCommon & { type: "text"; props: TextProps })
  | (LayerCommon & { type: "image"; props: ImageProps });

export type PosterDocument = {
  width: number;
  height: number;
  layers: PosterLayer[];
};

export type FormatPreset =
  | "instagram_portrait"
  | "instagram_square"
  | "instagram_story"
  | "a4_portrait"
  | "a4_landscape"
  | "custom";

export type PosterFormat = { preset: FormatPreset; width: number; height: number };

export type StylePreference =
  | "auto"
  | "luxury"
  | "minimal"
  | "futuristic"
  | "cinematic"
  | "editorial"
  | "abstract"
  | "corporate"
  | "metallic_3d"
  | "creative_experimental";

export type AchievementCategory =
  | "academic_achievement"
  | "research_achievement"
  | "faculty_appreciation"
  | "student_achievement"
  | "awards_recognition"
  | "international_awards"
  | "publications"
  | "sports_achievement"
  | "institutional_achievement"
  | "event_appreciation"
  | "professional_recognition"
  | "innovation_entrepreneurship"
  | "cultural_achievement"
  | "competition_winners";

export type PosterType = "achievement" | "admission";

export type PosterContent = {
  /** achievement (appreciation) or admission (programme) poster; defaults to achievement */
  posterType?: PosterType;
  posterTitle: string;
  /** empty for admission posters */
  personName: string;
  /** achievement posters: a student is shown with a register number, staff with a designation */
  personRole?: "student" | "staff" | null;
  registerNumber?: string | null;
  designation?: string | null;
  achievementTitle: string;
  achievementDescription?: string | null;
  awardName?: string | null;
  eventName?: string | null;
  achievementDate?: string | null;
  organizationName: string;
  schoolName?: string | null;
  departmentName?: string | null;
  additionalInfo?: string | null;
  /** admission posters: big programme name ("BBA") and its specialisation ("Logistics") */
  programmeTitle?: string | null;
  programmeSubtitle?: string | null;
  /** bullet points: career roles, programme features or achievement highlights */
  highlights?: string[];
  /** short two-tone line, e.g. "Keep the Global Economy Moving" */
  tagline?: string | null;
  academicYear?: string | null;
  contactPhone?: string | null;
  website?: string | null;
};

export type BrandingInput = {
  organizationLogoUrl?: string | null;
  schoolLogoUrl?: string | null;
  departmentLogoUrl?: string | null;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  logoPosition: "top_left" | "top_right" | "top_center" | "bottom_footer";
  brandingLocked: boolean;
  /** official QR code image (uploaded in Branding); generated from the website when absent */
  qrUrl?: string | null;
  /** official header banner placed across the top instead of individual logos */
  headerUrl?: string | null;
  website?: string | null;
  contactPhone?: string | null;
};

export type PosterAssetsInput = {
  personPhotos: string[];
  achievementPhotos: string[];
  eventPhotos: string[];
  supportingPhotos: string[];
  /** logos uploaded in the wizard override the organization's stored logo */
  extraLogos: string[];
};

export type DesignBrief = {
  category: AchievementCategory;
  tone: string;
  kicker: string;
  appreciationLine: string | null;
  motifs: string[];
  colorMood: string;
  source: "llm" | "rules";
  provider?: string;
};

export type DesignDirection = {
  themeKey: string;
  layoutKey: string;
  typographyKey: string;
  elements: string[];
  signature: string;
  seed: number;
};

export type DesignSpec = DesignDirection & {
  themeName: string;
  layoutName: string;
  typographyName: string;
  brief: DesignBrief;
  palette: ThemePalette;
  artworkPrompt?: string;
};

export type ThemePalette = {
  background: string[];
  surface: string;
  text: string;
  muted: string;
  accent: string;
  accent2: string;
  dark: boolean;
};
