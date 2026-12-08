import type {
  BrandingInput,
  DesignBrief,
  DesignDirection,
  ImageClip,
  PosterAssetsInput,
  PosterContent,
  PosterDocument,
  PosterLayer,
  StylePreference,
  ThemePalette,
} from "@/types/poster";
import { TYPOGRAPHY, type TypographySet } from "./catalog";
import { contrastRatio, mix, readableOn, withAlpha } from "./color";
import { formatDate } from "./composer";
import { hashString, mulberry32, pick, range, type Rng } from "./random";
import { estimateHeight, estimateLines, fitFontSize } from "./text-metrics";

/**
 * Institutional poster format: the university house style used for every poster.
 *
 *   ┌──────────── logo lockup ────────────┐
 *   │ BIG TITLE            • highlight    │
 *   │ Subtitle             • highlight    │
 *   │ Tagline       [ hero photo ]        │
 *   ├─────────────── colour band ─────────┤
 *   │ [QR]  Contact · phone · web   CTA   │
 *   └─────────────────────────────────────┘
 *
 * Every concept keeps this structure but varies the colour theme, the layout variant
 * (mirrored, centred, split, card), the typography, the band edge, the QR side and the
 * background decoration, and the selector avoids the organization's recent designs.
 */

/* ------------------------------------------------------------------ */
/* Colour themes                                                       */
/* ------------------------------------------------------------------ */

export type InstTheme = {
  key: string;
  name: string;
  styles: StylePreference[];
  dark: boolean;
  bg: [string, string, string];
  title: string;
  ink: string;
  muted: string;
  accent: string;
  band: [string, string];
  bandInk: string;
  highlight: string;
  squares: [string, string, string];
  art: string;
};

const light = (t: Omit<InstTheme, "dark" | "ink" | "muted" | "bandInk"> & Partial<Pick<InstTheme, "ink" | "muted" | "bandInk">>): InstTheme => ({
  dark: false,
  ink: "#0b1220",
  muted: "#3b4658",
  bandInk: "#ffffff",
  ...t,
});

export const INST_THEMES: InstTheme[] = [
  light({ key: "inst_ocean", name: "Ocean Blue", styles: ["auto", "minimal", "corporate"], bg: ["#f7fbff", "#e6f2fc", "#d3e8f8"], title: "#1479bd", accent: "#1479bd", band: ["#1683c9", "#0f6aa8"], highlight: "#ffe414", squares: ["#f26b21", "#25aae1", "#8cc63f"], art: "bright airy sky blue daylight, soft white clouds, clean and optimistic" }),
  light({ key: "inst_royal", name: "Royal Purple", styles: ["auto", "luxury", "editorial"], bg: ["#fbf8ff", "#f0e8fc", "#e3d6f7"], title: "#6a2c9f", accent: "#8e3fc6", band: ["#6a2c9f", "#4c1d7a"], highlight: "#ffd23f", squares: ["#f26b21", "#00b4b4", "#ffd23f"], art: "soft lavender and violet light, elegant gentle gradients" }),
  light({ key: "inst_emerald", name: "Emerald", styles: ["auto", "minimal", "abstract"], bg: ["#f5fcf8", "#e2f5ea", "#cbecd8"], title: "#0f8a4f", accent: "#12a15c", band: ["#0f8a4f", "#0a6a3c"], highlight: "#fff35c", squares: ["#f9a825", "#4dd0e1", "#ffffff"], art: "fresh green and mint daylight, natural calm atmosphere" }),
  light({ key: "inst_crimson", name: "Crimson", styles: ["auto", "cinematic", "corporate"], bg: ["#fff8f7", "#fde8e5", "#f9d4ce"], title: "#c1272d", accent: "#d63a40", band: ["#c1272d", "#8e1a1f"], highlight: "#ffd166", squares: ["#ffd166", "#4cc9f0", "#06d6a0"], art: "warm rose and coral light, energetic yet clean" }),
  light({ key: "inst_saffron", name: "Saffron", styles: ["auto", "creative_experimental", "abstract"], bg: ["#fffaf3", "#ffefdc", "#ffe0bf"], title: "#d9530a", accent: "#f07316", band: ["#e8590c", "#b84308"], highlight: "#fff3a3", squares: ["#ffffff", "#2b9348", "#1d4ed8"], art: "warm golden-hour saffron light, cheerful and bright" }),
  light({ key: "inst_teal", name: "Teal", styles: ["auto", "minimal", "futuristic"], bg: ["#f4fcfc", "#e0f4f4", "#c8eaea"], title: "#0f7f86", accent: "#11959d", band: ["#0f7f86", "#0a5d63"], highlight: "#ffe066", squares: ["#ff7f50", "#ffe066", "#9be15d"], art: "cool teal and aqua light, modern and calm" }),
  light({ key: "inst_navy", name: "Navy & Gold", styles: ["auto", "luxury", "corporate"], bg: ["#f7f8fc", "#e8ebf5", "#d6dcee"], title: "#14245e", accent: "#b8860b", band: ["#14245e", "#0b1640"], highlight: "#f4c430", squares: ["#f4c430", "#e63946", "#4cc9f0"], art: "refined navy and soft gold light, prestigious academic mood" }),
  light({ key: "inst_magenta", name: "Magenta", styles: ["auto", "creative_experimental", "abstract"], bg: ["#fff7fc", "#fbe5f3", "#f5cfe7"], title: "#b0187f", accent: "#c81d8e", band: ["#b0187f", "#7d1059"], highlight: "#ffe45e", squares: ["#ffe45e", "#4cc9f0", "#80ed99"], art: "vibrant magenta and pink light, creative and lively" }),
  light({ key: "inst_indigo", name: "Indigo", styles: ["auto", "futuristic", "metallic_3d"], bg: ["#f8f8ff", "#e9e8fd", "#d7d5fa"], title: "#3a2fc4", accent: "#4f46e5", band: ["#3a2fc4", "#26208f"], highlight: "#ffd60a", squares: ["#ffd60a", "#ff6b6b", "#4cd4b0"], art: "indigo and periwinkle light with subtle tech glow" }),
  light({ key: "inst_forest", name: "Forest", styles: ["auto", "editorial", "minimal"], bg: ["#f8fbf3", "#ebf3de", "#dbe9c6"], title: "#3a6b1f", accent: "#5a8f2c", band: ["#3a6b1f", "#274a14"], highlight: "#ffde59", squares: ["#ffde59", "#ff914d", "#5ce1e6"], art: "earthy olive and leaf green daylight, grounded and warm" }),
  { key: "inst_midnight", name: "Midnight", styles: ["auto", "futuristic", "cinematic", "metallic_3d"], dark: true, bg: ["#0a1430", "#102352", "#0a1430"], title: "#4cc9f0", ink: "#ffffff", muted: "#b8c6e8", accent: "#4cc9f0", band: ["#1b3a8a", "#0f2560"], bandInk: "#ffffff", highlight: "#ffd60a", squares: ["#4cc9f0", "#ffd60a", "#f72585"], art: "deep midnight blue with glowing cyan light, futuristic night atmosphere" },
  { key: "inst_maroon", name: "Maroon & Gold", styles: ["auto", "luxury", "cinematic"], dark: true, bg: ["#2a0b12", "#45121f", "#2a0b12"], title: "#f4c430", ink: "#fff8ec", muted: "#e6cfb0", accent: "#f4c430", band: ["#f4c430", "#d9a514"], bandInk: "#2a0b12", highlight: "#7a1426", squares: ["#7a1426", "#ffffff", "#2a0b12"], art: "rich maroon with warm golden light, ceremonial and grand" },
  // Built from the organization's own brand colours at compose time.
  light({ key: "inst_brand", name: "University Brand", styles: ["auto", "corporate", "minimal", "luxury"], bg: ["#ffffff", "#f1f5f9", "#e2e8f0"], title: "#1e3a8a", accent: "#7c3aed", band: ["#1e3a8a", "#172554"], highlight: "#f59e0b", squares: ["#f59e0b", "#7c3aed", "#94a3b8"], art: "clean light background tinted with the university brand colours" }),
];

export const INST_THEME_MAP: Record<string, InstTheme> = Object.fromEntries(INST_THEMES.map((t) => [t.key, t]));

export function resolveInstTheme(key: string, branding: BrandingInput): InstTheme {
  const base = INST_THEME_MAP[key] ?? INST_THEMES[0];
  if (key !== "inst_brand") return base;
  const p = branding.primaryColor;
  const title = contrastRatio(p, "#ffffff") >= 3 ? p : mix(p, "#000000", 0.35);
  const bg: [string, string, string] = [mix("#ffffff", p, 0.03), mix("#ffffff", p, 0.09), mix("#ffffff", p, 0.17)];
  const accent = contrastRatio(branding.secondaryColor, bg[1]) >= 3 ? branding.secondaryColor : title;
  const band: [string, string] = [title, mix(title, "#000000", 0.25)];
  const bandInk = readableOn(band[0], ["#ffffff", "#0b1220"]);
  const highlight = contrastRatio(branding.accentColor, band[0]) >= 2.5 ? branding.accentColor : readableOn(band[0], ["#ffe414", "#ffffff", "#0b1220"]);
  return { ...base, title, bg, accent, band, bandInk, highlight, squares: [branding.accentColor, branding.secondaryColor, mix(p, "#ffffff", 0.55)] };
}

export function instPalette(t: InstTheme): ThemePalette {
  return { background: [...t.bg], surface: t.dark ? t.bg[1] : "#ffffff", text: t.ink, muted: t.muted, accent: t.title, accent2: t.accent, dark: t.dark };
}

/* ------------------------------------------------------------------ */
/* Layout variants and typography                                      */
/* ------------------------------------------------------------------ */

export const INST_LAYOUTS: Record<string, { name: string }> = {
  inst_classic: { name: "Institutional · Classic" },
  inst_mirror: { name: "Institutional · Mirrored" },
  inst_spotlight: { name: "Institutional · Spotlight" },
  inst_split: { name: "Institutional · Split" },
  inst_split_mirror: { name: "Institutional · Split Mirrored" },
  inst_showcase: { name: "Institutional · Showcase" },
};

export const INST_TYPOGRAPHY = ["modern_sans", "bold_display", "condensed", "geometric"] as const;

export const isInstitutionalSignature = (signature: string) => signature.startsWith("inst_");

/* ------------------------------------------------------------------ */
/* Direction selection                                                 */
/* ------------------------------------------------------------------ */

export type InstVariationInput = {
  style: StylePreference;
  count: number;
  recentSignatures: string[];
  seed: string;
};

const BAND_EDGES = ["flat", "slant", "inset"] as const;
const DECOR = ["dots", "rings", "waves"] as const;

export function selectInstitutionalDirections(input: InstVariationInput): DesignDirection[] {
  const rng = mulberry32(hashString(`inst:${input.seed}`));
  const usedThemes = new Map<string, number>();
  const usedLayouts = new Map<string, number>();
  const usedTypo = new Map<string, number>();
  const usedSigs = new Set<string>();
  const usedExtras = new Set<string>();
  const out: DesignDirection[] = [];

  const candidates: { theme: InstTheme; layout: string; typo: string; sig: string }[] = [];
  for (const theme of INST_THEMES) {
    for (const layout of Object.keys(INST_LAYOUTS)) {
      for (const typo of INST_TYPOGRAPHY) candidates.push({ theme, layout, typo, sig: `${theme.key}|${layout}|${typo}` });
    }
  }

  for (let i = 0; i < input.count; i++) {
    let best: (typeof candidates)[number] | null = null;
    let bestScore = -Infinity;
    for (const c of candidates) {
      if (usedSigs.has(c.sig)) continue;
      let score = input.style !== "auto" && c.theme.styles.includes(input.style) ? 6 : 0;
      input.recentSignatures.forEach((sig, idx) => {
        const recency = idx < 8 ? 1 : idx < 24 ? 0.45 : 0.15;
        const [t, l] = sig.split("|");
        if (sig === c.sig) score -= 8 * recency;
        else if (t === c.theme.key && l === c.layout) score -= 3 * recency;
        else if (t === c.theme.key) score -= 0.8 * recency;
        else if (l === c.layout) score -= 0.4 * recency;
      });
      score -= (usedThemes.get(c.theme.key) ?? 0) * 9; // a different colour theme per concept
      score -= (usedLayouts.get(c.layout) ?? 0) * 6;
      score -= (usedTypo.get(c.typo) ?? 0) * 1.5;
      score += rng() * 3;
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    if (!best) break;
    usedSigs.add(best.sig);
    usedThemes.set(best.theme.key, (usedThemes.get(best.theme.key) ?? 0) + 1);
    usedLayouts.set(best.layout, (usedLayouts.get(best.layout) ?? 0) + 1);
    usedTypo.set(best.typo, (usedTypo.get(best.typo) ?? 0) + 1);

    let extras: string[] = [];
    for (let attempt = 0; attempt < 8; attempt++) {
      extras = [`band:${pick(rng, BAND_EDGES)}`, `qr:${rng() > 0.5 ? "left" : "right"}`, `decor:${pick(rng, DECOR)}`];
      if (!usedExtras.has(extras.join(","))) break;
    }
    usedExtras.add(extras.join(","));
    out.push({ themeKey: best.theme.key, layoutKey: best.layout, typographyKey: best.typo, elements: extras, signature: best.sig, seed: Math.floor(rng() * 2 ** 31) });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Artwork prompt                                                      */
/* ------------------------------------------------------------------ */

export function buildInstitutionalArtworkPrompt(direction: DesignDirection, brief: DesignBrief, content: PosterContent): string {
  const theme = INST_THEME_MAP[direction.themeKey] ?? INST_THEMES[0];
  const admission = content.posterType === "admission";
  // what the poster is actually about, in the user's own words (trimmed), so the scene fits this poster
  const about = (admission
    ? [content.programmeTitle, content.programmeSubtitle, ...(content.highlights ?? []).slice(0, 3)]
    : [content.achievementTitle, content.awardName, content.eventName, content.achievementDescription])
    .map((s) => (s ?? "").replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("; ")
    .slice(0, 320);
  const subject = admission
    ? `a university admissions poster for the programme ${[content.programmeTitle, content.programmeSubtitle].filter(Boolean).join(" ")}`
    // no quotation marks: image models copy quoted words onto objects as (misspelt) writing
    : `a university appreciation poster; the theme is ${(about || brief.category.replace(/_/g, " ")).replace(/["'@#]/g, "")}`;
  // the person stands on the hero side; keep the text side calm
  const heroRight = !["inst_mirror", "inst_split_mirror"].includes(direction.layoutKey);
  const centred = direction.layoutKey === "inst_spotlight";
  return [
    `Premium key-visual background artwork for ${subject}, like a poster designed in Photoshop by a top agency.`,
    admission && about ? `The programme: ${about}.` : "",
    `Build a creative, symbolic scene from objects and environments that clearly evoke this subject (${brief.motifs.slice(0, 4).join(", ")}), with depth, dramatic soft lighting, light rays, subtle bokeh and elegant 3D abstract shapes.`,
    `Colour atmosphere: ${theme.art}.`,
    centred
      ? `Composition: the top 45% is soft and uncluttered for the headline; the centre-bottom is a glowing stage-like space where a person will be placed later; the main symbolic details sit on both sides of it.`
      : `Composition: the top 25% is soft and uncluttered for the header; the ${heroRight ? "left" : "right"} half is calm with low detail for text; the ${heroRight ? "right" : "left"} half has a glowing backdrop where a person will be placed later, with the symbolic details around it.`,
    `Every object and surface is plain and blank, with no writing, labels or signs on it.`,
    `Strictly no people, no faces, no hands, no text, no letters, no numbers, no logos, no emblems, no flags, no watermarks.`,
    `Ultra high quality, crisp, cinematic advertising look.`,
  ].filter(Boolean).join(" ");
}

/* ------------------------------------------------------------------ */
/* Composition                                                         */
/* ------------------------------------------------------------------ */

export type InstComposeInput = {
  width: number;
  height: number;
  direction: DesignDirection;
  brief: DesignBrief;
  content: PosterContent;
  branding: BrandingInput;
  assets: PosterAssetsInput;
  artworkUrl?: string | null;
  /** QR code image: the uploaded official QR, or one generated from the website */
  qrUrl?: string | null;
  /** the first person photo with its background removed (transparent PNG, trimmed to the person) */
  cutout?: { url: string; width: number; height: number } | null;
};

type Align = "left" | "center" | "right";
type Box = { x: number; y: number; w: number; h: number };
type ABox = Box & { align: Align };
type Plan = {
  title: ABox;
  bullets: ABox & { chips?: boolean };
  tagline: ABox | null;
  photo: Box & { clip: ImageClip };
  card?: Box;
};
type Ctx = { W: number; H: number; S: number; m: number; top: number; bottom: number; land: boolean; hasPhoto: boolean };

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** fitFontSize, but also small enough that the longest word fits on one line (renderers never break inside a word). */
function fitWords(text: string, max: number, min: number, width: number, widthFactor: number, maxLines: number, charSpacing = 0, uppercase = false) {
  // split only on breaking whitespace: a no-break space joins two words into one unbreakable unit
  const longest = Math.max(1, ...text.split(/[ \t\r\n]+/).map((w) => w.length));
  const perChar = widthFactor * (uppercase ? 1.12 : 1) + charSpacing / 1000;
  const byWord = (width * 0.96) / (longest * perChar);
  return Math.max(Math.min(min, byWord), Math.round(Math.min(fitFontSize(text, max, min, width, widthFactor, maxLines, charSpacing, uppercase), byWord)));
}

function mirror(plan: Plan, W: number): Plan {
  const flip = <T extends Box>(b: T): T => ({ ...b, x: W - b.x - b.w });
  const flipA = (b: ABox): ABox => ({ ...flip(b), align: b.align === "left" ? "right" : b.align === "right" ? "left" : "center" });
  return {
    title: flipA(plan.title),
    // highlights stay left-aligned so the bullets line up, as in the house style
    bullets: { ...flip(plan.bullets), align: plan.bullets.align },
    tagline: plan.tagline ? flipA(plan.tagline) : null,
    photo: flip(plan.photo),
    card: plan.card ? flip(plan.card) : undefined,
  };
}

function classic(c: Ctx): Plan {
  const { W, S, m, top, bottom, land } = c;
  const body = bottom - top;
  if (land) return split(c);
  return {
    title: { x: m, y: top, w: W * 0.5 - m, h: body * 0.36, align: "left" },
    bullets: { x: W * 0.56, y: top + S * 0.01, w: W - m - W * 0.56, h: body * 0.34, align: "left" },
    tagline: { x: m, y: top + body * 0.52, w: W * 0.29 - m, h: body * 0.42, align: "left" },
    photo: { x: W * 0.3, y: top + body * 0.33, w: W * 0.44, h: body * 0.67, clip: "arch" },
  };
}

function spotlight(c: Ctx): Plan {
  const { W, S, m, top, bottom, land } = c;
  if (land) return mirror(split(c), W);
  const body = bottom - top;
  return {
    title: { x: m, y: top, w: W - 2 * m, h: body * 0.3, align: "center" },
    bullets: { x: m, y: top + body * 0.31, w: W - 2 * m, h: body * 0.17, align: "center", chips: true },
    tagline: { x: W * 0.74, y: top + body * 0.6, w: W - m - W * 0.74, h: body * 0.38, align: "left" },
    photo: { x: W * 0.28, y: top + body * 0.5, w: W * 0.44, h: body * 0.5 + S * 0.005, clip: "arch" },
  };
}

function split(c: Ctx): Plan {
  const { W, m, top, bottom, land } = c;
  const body = bottom - top;
  const colW = (land ? W * 0.46 : W * 0.5) - m;
  const px = land ? W * 0.5 : W * 0.53;
  return {
    title: { x: m, y: top, w: colW, h: body * 0.36, align: "left" },
    bullets: { x: m, y: top + body * 0.38, w: colW, h: body * 0.32, align: "left" },
    tagline: { x: m, y: top + body * 0.72, w: colW, h: body * 0.28, align: "left" },
    photo: { x: px, y: top + body * 0.03, w: W - px - m * 0.6, h: body * 0.97, clip: "arch" },
  };
}

function showcase(c: Ctx): Plan {
  const { W, S, m, top, bottom, land, hasPhoto } = c;
  if (land) return split(c);
  const body = bottom - top;
  const d = Math.min(W * 0.36, body * 0.42);
  const card = { x: m, y: top + Math.max(body * 0.44, d + S * 0.03), w: W - 2 * m, h: 0 };
  card.h = bottom - card.y - S * 0.03;
  const pad = S * 0.045;
  return {
    title: { x: m, y: top, w: W - 2 * m - d - S * 0.04, h: d, align: "left" },
    photo: { x: W - m - d, y: top, w: d, h: d, clip: "circle" },
    card,
    bullets: hasPhoto
      ? { x: card.x + pad, y: card.y + pad, w: card.w * 0.56 - pad, h: card.h - 2 * pad, align: "left" }
      : { x: card.x + pad, y: card.y + pad, w: card.w - 2 * pad, h: card.h - 2 * pad, align: "left" },
    tagline: hasPhoto ? { x: card.x + card.w * 0.6, y: card.y + pad, w: card.w * 0.4 - pad, h: card.h - 2 * pad, align: "left" } : null,
  };
}

const LAYOUTS: Record<string, (c: Ctx) => Plan> = {
  inst_classic: classic,
  inst_mirror: (c) => mirror(classic(c), c.W),
  inst_spotlight: spotlight,
  inst_split: split,
  inst_split_mirror: (c) => mirror(split(c), c.W),
  inst_showcase: showcase,
};

/** Splits "Keep the Global Economy Moving" into a lead-in and an emphasised remainder. */
function splitTagline(t: string): [string, string] {
  const words = t.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 2) return ["", words.join(" ")];
  const k = Math.min(3, Math.max(1, Math.round(words.length * 0.35)));
  return [words.slice(0, k).join(" "), words.slice(k).join(" ")];
}

function ctaText(content: PosterContent, brief: DesignBrief): { small: string; big: string; year: string } {
  const year = content.academicYear?.trim() || (content.achievementDate ? content.achievementDate.slice(0, 4) : "");
  let phrase: string;
  if (content.posterType === "admission") phrase = content.posterTitle || "Admissions Open";
  else phrase = brief.kicker && norm(brief.kicker) !== norm(content.posterTitle) ? brief.kicker : "Celebrating Excellence";
  const words = phrase.trim().split(/\s+/);
  const big = words.length > 1 ? words[words.length - 1] : words[0];
  return { small: words.length > 1 ? words.slice(0, -1).join(" ") : "", big, year };
}

export function composeInstitutional(input: InstComposeInput): PosterDocument & { warnings: string[]; palette: ThemePalette } {
  const { width: W, height: H, direction, brief, content, branding, assets } = input;
  const theme = resolveInstTheme(direction.themeKey, branding);
  const typo: TypographySet = TYPOGRAPHY[direction.typographyKey] ?? TYPOGRAPHY.modern_sans;
  const rng: Rng = mulberry32(direction.seed);
  const flag = (name: string, fallback: string) => direction.elements.find((e) => e.startsWith(`${name}:`))?.split(":")[1] ?? fallback;
  const bandEdgeFlag = flag("band", "flat");
  // the slim achievement strip is too thin for the inset card
  const bandEdge = content.posterType !== "admission" && bandEdgeFlag === "inset" ? "flat" : bandEdgeFlag;
  const qrSide = flag("qr", "left");
  const decor = flag("decor", "dots");
  const admission = content.posterType === "admission";

  const S = Math.min(W, H);
  const m = S * 0.065;
  const land = W > H * 1.1;
  const warnings: string[] = [];
  const layers: PosterLayer[] = [];
  let n = 0;
  const id = () => `layer-${++n}`;
  const shape = (name: string, props: Extract<PosterLayer, { type: "shape" }>["props"]) => layers.push({ id: id(), type: "shape", name, role: "decoration", props });
  const text = (name: string, role: NonNullable<PosterLayer["role"]>, props: Extract<PosterLayer, { type: "text" }>["props"], locked?: boolean) =>
    layers.push({ id: id(), type: "text", name, role, locked, props });

  const headerH = S * (branding.headerUrl ? 0.14 : 0.12);
  const headerY = m * 0.75;
  // achievement posters show only what was entered: a slim brand strip instead of the QR / contact / call-to-action footer
  const footerText = admission ? "" : [content.schoolName, content.departmentName].map((s) => s?.trim()).filter(Boolean).join("  ·  ");
  const bandH = admission ? Math.max(S * 0.2, H * 0.155) : S * (footerText ? 0.075 : 0.035);
  const bandTop = H - bandH;
  const top = headerY + headerH + S * 0.045;
  const bottom = bandTop;

  const photo = assets.personPhotos[0] ?? assets.achievementPhotos[0] ?? assets.eventPhotos[0] ?? null;
  const ctx: Ctx = { W, H, S, m, top, bottom, land, hasPhoto: !!photo };
  const plan = (LAYOUTS[direction.layoutKey] ?? classic)(ctx);
  if (!admission) {
    // no generic tagline on achievement posters: give its space to the appreciation points or the photo
    const tg = plan.tagline;
    if (plan.card) {
      const pad = S * 0.045;
      plan.bullets = { ...plan.bullets, w: plan.card.w - 2 * pad };
    } else if (tg && Math.abs(tg.x - plan.bullets.x) < 1 && tg.y >= plan.bullets.y) {
      plan.bullets = { ...plan.bullets, h: tg.y + tg.h - plan.bullets.y };
    } else if (tg) {
      // tagline sat beside the photo: centre a wider hero instead
      const w = Math.min(W * 0.6, plan.photo.w * 1.3);
      plan.photo = { ...plan.photo, x: (W - w) / 2, w };
    }
    plan.tagline = null;
  }

  /* 1. background ---------------------------------------------------- */
  layers.push({
    id: id(), type: "background", name: "Background", role: "background",
    props: {
      fill: { type: "linear", angle: 90, colors: theme.bg },
      imageUrl: input.artworkUrl ?? null,
      // wash the AI artwork where the text sits: the left or right column on split layouts, the top elsewhere
      overlay: input.artworkUrl
        ? direction.layoutKey === "inst_split" || direction.layoutKey === "inst_split_mirror" || land
          ? { type: "linear", angle: plan.title.x > W / 2 ? 180 : 0, colors: [withAlpha(theme.bg[0], 0.93), withAlpha(theme.bg[1], 0.78), withAlpha(theme.bg[2], 0.1)], stops: [0, 0.45, 0.75] }
          : { type: "linear", angle: 90, colors: [withAlpha(theme.bg[0], 0.92), withAlpha(theme.bg[1], 0.55), withAlpha(theme.bg[2], 0.12)] }
        : null,
      overlayOpacity: 1,
    },
  });

  /* 2. light decoration --------------------------------------------- */
  const soft = theme.dark ? withAlpha(theme.accent, 0.12) : "rgba(255,255,255,0.65)";
  shape("Soft light", { shape: "circle", left: W * range(rng, 0.45, 0.7), top: -S * 0.35, width: S * 0.9, height: S * 0.9, fill: { type: "radial", colors: [soft, withAlpha(theme.bg[0], 0)] } });
  if (decor === "dots") {
    const ox = plan.photo.x + plan.photo.w * 0.7;
    const oy = plan.photo.y + plan.photo.h * 0.08;
    const g = S * 0.028;
    for (let r = 0; r < 5; r++) for (let col = 0; col < 6; col++) {
      if (rng() < 0.18) continue;
      shape("Dot", { shape: "circle", left: ox + col * g, top: oy + r * g, width: S * 0.008, height: S * 0.008, fill: theme.accent, opacity: 0.35 });
    }
  } else if (decor === "rings") {
    const cx = plan.photo.x + plan.photo.w / 2;
    const cy = plan.photo.y + plan.photo.h * 0.35;
    [1.25, 1.55, 1.9].forEach((k, i) => {
      const d = plan.photo.w * k;
      shape("Halo ring", { shape: "ring", left: cx - d / 2, top: cy - d / 2, width: d, height: d, stroke: theme.accent, strokeWidth: Math.max(1.5, S * 0.003), opacity: 0.22 - i * 0.06 });
    });
  } else {
    for (let i = 0; i < 3; i++) {
      const y0 = top + (bottom - top) * (0.35 + i * 0.12);
      shape("Light band", { shape: "polygon", left: 0, top: 0, width: W, height: H, points: [{ x: 0, y: y0 + S * 0.12 }, { x: W, y: y0 - S * 0.1 }, { x: W, y: y0 - S * 0.06 }, { x: 0, y: y0 + S * 0.16 }], fill: theme.accent, opacity: 0.05 + i * 0.015 });
    }
  }

  /* 3. hero photo, or a tagline medallion when there is no photo ---- */
  const ph = plan.photo;
  let medallion: Box | null = null;
  const cut = input.cutout && photo === assets.personPhotos[0] && input.cutout.width > 0 && input.cutout.height > 0 ? input.cutout : null;
  if (cut && ph.clip !== "circle") {
    // studio composite: the person stands on the footer band in front of a colour arch and a glow
    const aspect = cut.width / cut.height;
    let h = ph.h * 1.04;
    let w = h * aspect;
    if (w > ph.w) { w = ph.w; h = w / aspect; }
    const left = ph.x + (ph.w - w) / 2;
    const imgTop = bottom + S * 0.02 - h;
    const archW = Math.min(ph.w * 0.92, w * 1.05);
    const archTop = imgTop + h * 0.12;
    shape("Hero glow", { shape: "circle", left: ph.x + ph.w / 2 - ph.w * 0.75, top: imgTop - ph.w * 0.2, width: ph.w * 1.5, height: ph.w * 1.5, fill: { type: "radial", colors: [withAlpha(theme.accent, theme.dark ? 0.4 : 0.3), withAlpha(theme.accent, 0)] } });
    shape("Hero arch", { shape: "rect", left: ph.x + (ph.w - archW) / 2, top: archTop, width: archW, height: bottom - archTop + S * 0.02, rx: archW / 2, fill: { type: "linear", angle: 90, colors: [withAlpha(theme.band[0], 0.9), withAlpha(theme.band[1], 0.55)] } });
    shape("Hero arch line", { shape: "rect", left: ph.x + (ph.w - archW) / 2 - S * 0.018, top: archTop - S * 0.018, width: archW + S * 0.036, height: bottom - archTop + S * 0.04, rx: archW / 2 + S * 0.018, fill: "rgba(0,0,0,0)", stroke: theme.highlight, strokeWidth: Math.max(2, S * 0.004), opacity: 0.7 });
    layers.push({
      id: id(), type: "image", name: "Hero cutout", role: "person_photo",
      props: {
        src: cut.url, left, top: imgTop, width: w, height: h, fit: "contain",
        shadow: { color: theme.dark ? "rgba(0,0,0,0.5)" : "rgba(15,23,42,0.25)", blur: 34, offsetX: 0, offsetY: 16 },
      },
    });
  } else if (photo) {
    if (ph.clip === "circle") {
      [1.1, 1.24].forEach((k, i) => {
        const d = ph.w * k;
        shape("Photo ring", { shape: "ring", left: ph.x + ph.w / 2 - d / 2, top: ph.y + ph.h / 2 - d / 2, width: d, height: d, stroke: i ? theme.accent : theme.title, strokeWidth: Math.max(2, S * (i ? 0.003 : 0.006)), opacity: i ? 0.45 : 0.9 });
      });
    } else {
      const off = S * 0.028;
      shape("Photo backing", { shape: "rect", left: ph.x + (ph.x > W / 2 ? -off : off), top: ph.y - off, width: ph.w, height: ph.h, rx: ph.w / 2, fill: { type: "linear", angle: 90, colors: [withAlpha(theme.accent, 0.35), withAlpha(theme.title, 0.08)] } });
    }
    layers.push({
      id: id(), type: "image", name: "Hero photo", role: "person_photo",
      props: {
        src: photo, left: ph.x, top: ph.y, width: ph.w, height: ph.clip === "circle" ? ph.h : ph.h + S * 0.02, fit: "cover", clip: ph.clip,
        shadow: { color: theme.dark ? "rgba(0,0,0,0.45)" : "rgba(15,23,42,0.16)", blur: 28, offsetX: 0, offsetY: 12 },
      },
    });
  } else {
    const d = Math.min(ph.w, ph.h) * 0.92;
    medallion = { x: ph.x + (ph.w - d) / 2, y: ph.y + (ph.h - d) / 2, w: d, h: d };
    [1.1, 1.24].forEach((k, i) => {
      const dd = d * k;
      shape("Medallion ring", { shape: "ring", left: medallion!.x + d / 2 - dd / 2, top: medallion!.y + d / 2 - dd / 2, width: dd, height: dd, stroke: theme.accent, strokeWidth: Math.max(2, S * 0.004), opacity: i ? 0.25 : 0.5 });
    });
    shape("Medallion", { shape: "circle", left: medallion.x, top: medallion.y, width: d, height: d, fill: { type: "linear", angle: 135, colors: [theme.band[0], theme.band[1]] }, shadow: { color: "rgba(15,23,42,0.22)", blur: 30, offsetX: 0, offsetY: 14 } });
  }

  /* 4. title stack ---------------------------------------------------- */
  const tb = plan.title;
  const programmeKey = norm(`${content.programmeTitle ?? ""}${content.programmeSubtitle ?? ""}`);
  const dept = content.departmentName?.trim() ?? "";
  const kicker = admission
    ? dept && !programmeKey.includes(norm(dept)) && !norm(dept).includes(programmeKey) ? dept : ""
    : content.posterTitle;
  // Achievement posters: the person's name is the big title (as the programme is on admission posters).
  // keep a trailing initial ("Vignesh M") on the same line as the word before it
  const bigText = ((admission ? content.programmeTitle : content.personName) || content.posterTitle).trim().replace(/ (\S{1,2})$/, "\u00A0$1");
  const subText =
    (admission
      ? content.programmeSubtitle
      : content.personRole === "student" && content.registerNumber
        ? `Reg. No: ${content.registerNumber}`
        : content.designation) ?? "";
  const minorText = "";
  const h = typo.heading;
  const bigLines = bigText.length <= 9 ? 1 : 2;
  // reserve room as if the face were a little wider, so a fallback font never overlaps the subtitle
  const safeWf = Math.max(typo.widthFactor * 1.15, 0.55);
  let bigSize = fitWords(bigText, S * (bigLines === 1 ? 0.21 : 0.12), S * 0.05, tb.w, typo.widthFactor, bigLines, h.spacing ?? 0, h.uppercase);
  let subSize = fitWords(subText, S * (admission ? 0.075 : 0.04), S * (admission ? 0.03 : 0.022), tb.w, 0.58, 2);
  const kickSize = S * (admission ? 0.024 : 0.032);
  const minorSize = S * 0.03;
  const stackH = (k: number) =>
    (kicker ? kickSize * 1.9 : 0) +
    estimateHeight(bigText, bigSize * k, tb.w, safeWf, 0.98, h.spacing ?? 0, h.uppercase) +
    (subText ? estimateHeight(subText, subSize * k, tb.w, 0.55, 1.1) + S * 0.005 : 0) +
    (minorText ? estimateHeight(minorText, minorSize, tb.w, 0.52, 1.2) + S * 0.01 : 0);
  let k = 1;
  while (k > 0.55 && stackH(k) > tb.h) k -= 0.05;
  bigSize = Math.round(bigSize * k);
  subSize = Math.round(subSize * k);
  let y = tb.y;
  if (kicker) {
    text(admission ? "Kicker" : "Poster title", admission ? "kicker" : "poster_title", { text: kicker, left: tb.x, top: y, width: tb.w, maxHeight: kickSize * 1.6, fontFamily: typo.kicker.family, fontWeight: 700, fontSize: Math.round(kickSize), fill: theme.accent, textAlign: tb.align, charSpacing: 220, uppercase: true, lineHeight: 1.2 });
    y += kickSize * 1.9;
  }
  const bigH = estimateHeight(bigText, bigSize, tb.w, safeWf, 0.98, h.spacing ?? 0, h.uppercase);
  text(admission ? "Programme" : "Person name", admission ? "programme_title" : "person_name", {
    text: bigText, left: tb.x, top: y, width: tb.w, maxHeight: bigH * 1.15, fontFamily: h.family, fontWeight: Math.max(h.weight, 700), fontSize: bigSize,
    fill: theme.title, textAlign: tb.align, lineHeight: 0.98, charSpacing: h.spacing ?? 0, uppercase: h.uppercase,
  });
  y += bigH;
  if (subText) {
    const sh = estimateHeight(subText, subSize, tb.w, 0.55, 1.1);
    text(admission ? "Specialisation" : "Designation", admission ? "poster_title" : "designation", { text: subText, left: tb.x, top: y, width: tb.w, maxHeight: sh * 1.2, fontFamily: typo.body.family, fontWeight: typo.body.family === "Oswald" ? 500 : 600, fontSize: subSize, fill: theme.ink, textAlign: tb.align, lineHeight: 1.1 });
    y += sh + S * 0.005;
  }
  if (minorText) {
    text("Designation", "designation", { text: minorText, left: tb.x, top: y + S * 0.005, width: tb.w, maxHeight: minorSize * 2.6, fontFamily: typo.body.family, fontWeight: 500, fontSize: Math.round(minorSize), fill: theme.muted, textAlign: tb.align, lineHeight: 1.2 });
  }

  /* 5. highlights ----------------------------------------------------- */
  // Achievement posters: each line of the appreciation details is a point (a single long paragraph stays a paragraph), then the date.
  const descLines = (content.achievementDescription ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const descAsPoints = descLines.length > 1 || (descLines.length === 1 && descLines[0].length <= 70);
  const derived = admission
    ? []
    : [content.achievementTitle, content.awardName, content.eventName, ...(descAsPoints ? descLines.slice(0, 5) : []), formatDate(content.achievementDate)];
  const items = (content.highlights?.length ? content.highlights : derived).map((s) => (s ?? "").trim()).filter(Boolean).slice(0, 6);
  let bx = plan.bullets;
  // long appreciation lines read badly squeezed into chips: list them in a centred column instead
  if (!admission && bx.chips && items.some((t) => t.length > 30)) bx = { ...bx, chips: false, x: W * 0.2, w: W * 0.6 };
  const indent = S * 0.034;
  const listTotal = (s: number) => items.reduce((acc, t) => acc + estimateHeight(t, s, bx.w - indent, 0.57, 1.2) + s * 0.55, 0);
  let listSize = S * (admission ? 0.034 : 0.04);
  while (listSize > S * 0.019 && listTotal(listSize) > bx.h) listSize *= 0.94;
  if (plan.card && !admission && items.length && !bx.chips) {
    // shrink the card to its content and centre it in the space, so it never sits half empty
    const cd = plan.card;
    const pad = S * 0.045;
    const need = listTotal(listSize) + 2 * pad;
    if (need < cd.h) {
      const nh = Math.max(need, S * 0.16);
      plan.card = { ...cd, y: cd.y + (cd.h - nh) / 2, h: nh };
      bx = { ...bx, y: plan.card.y + pad + Math.max(0, (nh - need) / 2), h: nh - 2 * pad };
    }
  }
  if (plan.card) {
    const cd = plan.card;
    shape("Highlights card", { shape: "rect", left: cd.x, top: cd.y, width: cd.w, height: cd.h, rx: S * 0.03, fill: theme.dark ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.82)", stroke: theme.dark ? "rgba(255,255,255,0.18)" : withAlpha(theme.title, 0.12), strokeWidth: 1.5, shadow: { color: "rgba(15,23,42,0.12)", blur: 30, offsetX: 0, offsetY: 12 } });
    if (plan.tagline) shape("Card divider", { shape: "rect", left: cd.x + cd.w * 0.58, top: cd.y + S * 0.05, width: Math.max(1.5, S * 0.002), height: cd.h - S * 0.1, fill: theme.accent, opacity: 0.35 });
  }
  if (items.length && bx.chips) {
    const cols = items.length > 2 ? 2 : items.length;
    const rows = Math.ceil(items.length / cols);
    const gap = S * 0.018;
    const cw = (bx.w - gap * (cols - 1)) / cols;
    const chH = Math.min(S * 0.07, (bx.h - gap * (rows - 1)) / rows);
    const size = Math.min(...items.map((t) => fitFontSize(t, chH * 0.42, S * 0.016, cw - chH * 0.6, 0.58, 1)));
    items.forEach((t, i) => {
      const r = Math.floor(i / cols);
      const col = i % cols;
      const inRow = Math.min(cols, items.length - r * cols);
      const rowW = inRow * cw + (inRow - 1) * gap;
      const x = bx.x + (bx.w - rowW) / 2 + col * (cw + gap);
      const yy = bx.y + r * (chH + gap);
      shape("Highlight chip", { shape: "rect", left: x, top: yy, width: cw, height: chH, rx: chH / 2, fill: theme.dark ? "rgba(255,255,255,0.1)" : "rgba(255,255,255,0.85)", stroke: withAlpha(theme.accent, 0.45), strokeWidth: 1.5 });
      text(`Highlight ${i + 1}`, "highlights", { text: t, left: x + chH * 0.3, top: yy + (chH - size * 1.2) / 2, width: cw - chH * 0.6, maxHeight: chH, fontFamily: typo.body.family, fontWeight: 600, fontSize: size, fill: theme.ink, textAlign: "center", lineHeight: 1.2 });
    });
  } else if (items.length) {
    const size = listSize;
    if (listTotal(size) > bx.h) warnings.push("Some highlights are long; shorten them for a cleaner poster.");
    let yy = bx.y;
    items.forEach((t, i) => {
      const th = estimateHeight(t, size, bx.w - indent, 0.57, 1.2);
      const dot = Math.max(5, size * 0.3);
      shape("Bullet", { shape: "circle", left: bx.x, top: yy + size * 0.62 - dot / 2, width: dot, height: dot, fill: theme.accent });
      text(`Highlight ${i + 1}`, "highlights", { text: t, left: bx.x + indent, top: yy, width: bx.w - indent, maxHeight: th * 1.25, fontFamily: typo.body.family, fontWeight: 500, fontSize: Math.round(size), fill: theme.ink, textAlign: "left", lineHeight: 1.2 });
      yy += th + size * 0.55;
    });
    const desc = !admission && !descAsPoints ? content.achievementDescription?.trim() : "";
    if (desc) {
      const ds = Math.max(S * 0.018, size * 0.78);
      const rest = bx.y + bx.h - yy;
      if (estimateLines(desc, ds, bx.w, 0.5) <= 5 && estimateHeight(desc, ds, bx.w, 0.5, 1.3) <= rest) {
        text("Description", "achievement_description", { text: desc, left: bx.x, top: yy + size * 0.2, width: bx.w, maxHeight: rest, fontFamily: typo.body.family, fontWeight: 400, fontSize: Math.round(ds), fill: theme.muted, textAlign: "left", lineHeight: 1.3 });
      } else {
        warnings.push("The description did not fit this layout; add it in the editor if needed.");
      }
    }
  }

  /* 6. tagline -------------------------------------------------------- */
  const taglineText = content.tagline?.trim() || brief.appreciationLine?.trim() || (admission ? "Build Your Future With Us" : "Proud of Your Achievement");
  const [lead, emph] = splitTagline(taglineText);
  const drawTagline = (box: ABox, onBand: boolean) => {
    const leadColor = onBand ? withAlpha(theme.bandInk, 0.92) : theme.ink;
    const emphColor = onBand ? theme.highlight : theme.accent;
    let es = fitWords(emph, S * 0.062, S * 0.024, box.w, typo.widthFactor * 1.05, 3);
    const block = (s: number) => (lead ? estimateHeight(lead, s * 0.72, box.w, 0.52, 1.15) : 0) + estimateHeight(emph, s, box.w, typo.widthFactor * 1.05, 1.05) + S * 0.025;
    while (es > S * 0.02 && block(es) > box.h) es *= 0.94;
    es = Math.round(es);
    const ls = Math.round(es * 0.72);
    let ty = onBand ? box.y + (box.h - block(es)) / 2 : box.y;
    if (lead) {
      const lh = estimateHeight(lead, ls, box.w, 0.52, 1.15);
      text("Tagline lead", "tagline", { text: lead, left: box.x, top: ty, width: box.w, maxHeight: lh * 1.2, fontFamily: typo.body.family, fontWeight: 500, fontSize: ls, fill: leadColor, textAlign: box.align, lineHeight: 1.15 });
      ty += lh;
    }
    const eh = estimateHeight(emph, es, box.w, typo.widthFactor * 1.05, 1.05);
    text("Tagline", "tagline", { text: emph, left: box.x, top: ty, width: box.w, maxHeight: eh * 1.2, fontFamily: h.family, fontWeight: Math.max(h.weight, 700), fontSize: es, fill: emphColor, textAlign: box.align, lineHeight: 1.05, uppercase: false });
    const uw = Math.min(box.w * 0.6, S * 0.17);
    const ux = box.align === "center" ? box.x + (box.w - uw) / 2 : box.align === "right" ? box.x + box.w - uw : box.x;
    shape("Tagline underline", { shape: "rect", left: ux, top: ty + eh + S * 0.008, width: uw, height: Math.max(3, S * 0.005), rx: 2, fill: emphColor });
  };
  if (medallion && !admission) {
    // no photo on an achievement poster: the person's initials as a monogram (only entered data on the poster)
    const initials = (content.personName || content.posterTitle)
      .replace(/^(mr|mrs|ms|miss|dr|prof)\.?\s+/i, "")
      .split(/[\s.]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
    if (initials) {
      const ms = medallion.w * (initials.length > 1 ? 0.36 : 0.46);
      text("Monogram", "decoration", { text: initials, left: medallion.x, top: medallion.y + (medallion.h - ms * 1.05) / 2, width: medallion.w, maxHeight: ms * 1.3, fontFamily: h.family, fontWeight: 800, fontSize: Math.round(ms), fill: theme.highlight, textAlign: "center", lineHeight: 1, charSpacing: 40 });
    }
  } else if (medallion) {
    const inner = medallion.w * 0.66;
    drawTagline({ x: medallion.x + (medallion.w - inner) / 2, y: medallion.y + (medallion.h - inner) / 2, w: inner, h: inner, align: "center" }, true);
  } else if (plan.tagline) {
    drawTagline(plan.tagline, false);
  }

  /* 7. footer band ---------------------------------------------------- */
  const bandFill = { type: "linear" as const, angle: 0, colors: [theme.band[0], theme.band[1]] };
  let inner: Box;
  if (bandEdge === "inset") {
    const bx0 = m * 0.45;
    shape("Footer band", { shape: "rect", left: bx0, top: bandTop + S * 0.012, width: W - bx0 * 2, height: bandH - S * 0.012 - bx0, rx: S * 0.035, fill: bandFill, shadow: { color: "rgba(15,23,42,0.25)", blur: 26, offsetX: 0, offsetY: 10 } });
    inner = { x: m, y: bandTop + S * 0.012 + bandH * 0.1, w: W - 2 * m, h: bandH - S * 0.012 - bx0 - bandH * 0.2 };
  } else if (bandEdge === "slant") {
    const sl = S * 0.03;
    const up = qrSide === "left" ? [sl, -sl] : [-sl, sl];
    shape("Band accent", { shape: "polygon", left: 0, top: 0, width: W, height: H, points: [{ x: 0, y: bandTop + up[0] - S * 0.012 }, { x: W, y: bandTop + up[1] - S * 0.012 }, { x: W, y: bandTop + up[1] }, { x: 0, y: bandTop + up[0] }], fill: theme.squares[0] });
    shape("Footer band", { shape: "polygon", left: 0, top: 0, width: W, height: H, points: [{ x: 0, y: bandTop + up[0] }, { x: W, y: bandTop + up[1] }, { x: W, y: H }, { x: 0, y: H }], fill: bandFill });
    inner = { x: m, y: bandTop + sl + bandH * 0.08, w: W - 2 * m, h: bandH - sl - bandH * 0.18 };
  } else {
    shape("Footer band", { shape: "rect", left: 0, top: bandTop, width: W, height: bandH, fill: bandFill });
    inner = { x: m, y: bandTop + bandH * 0.13, w: W - 2 * m, h: bandH * 0.74 };
  }

  const locked = branding.brandingLocked;
  if (!admission) {
    if (footerText) {
      const fs = fitFontSize(footerText, S * 0.024, S * 0.015, inner.w, 0.56, 1);
      text("School & department", "school_department", { text: footerText, left: inner.x, top: inner.y + (inner.h - fs * 1.2) / 2, width: inner.w, maxHeight: fs * 1.5, fontFamily: typo.body.family, fontWeight: 600, fontSize: Math.round(fs), fill: theme.bandInk, textAlign: "center", lineHeight: 1.2, charSpacing: 60 }, locked);
    }
  } else {
  const qrUrl = input.qrUrl ?? null;
  const q = qrUrl ? Math.min(inner.h, S * 0.2) : 0;
  const ctaW = inner.w * (qrUrl ? 0.36 : 0.42);
  const gap = S * 0.035;
  const qrX = qrSide === "left" ? inner.x : inner.x + inner.w - q;
  const ctaX = qrSide === "left" ? inner.x + inner.w - ctaW : inner.x;
  const contactX = qrSide === "left" ? inner.x + q + (q ? gap : 0) : inner.x + ctaW + gap;
  const contactW = inner.w - q - ctaW - (q ? gap : 0) - gap;

  if (qrUrl) {
    const qy = inner.y + (inner.h - q) / 2;
    shape("QR tile", { shape: "rect", left: qrX, top: qy, width: q, height: q, rx: S * 0.008, fill: "#ffffff", shadow: { color: "rgba(0,0,0,0.18)", blur: 12, offsetX: 0, offsetY: 4 } });
    const pad = q * 0.07;
    layers.push({ id: id(), type: "image", name: "QR code", role: "qr_code", locked, props: { src: qrUrl, left: qrX + pad, top: qy + pad, width: q - pad * 2, height: q - pad * 2, fit: "contain" } });
  }

  // contact block
  const phone = content.contactPhone?.trim() || branding.contactPhone?.trim() || "";
  const site = (content.website?.trim() || branding.website?.trim() || "").replace(/^https?:\/\//, "").replace(/\/$/, "");
  const lines: { t: string; size: number; weight: number; color: string; role: NonNullable<PosterLayer["role"]>; name: string; pill?: boolean }[] = [];
  if (phone || site) {
    lines.push({ t: "Contact for more info:", size: S * 0.02, weight: 600, color: theme.band[1], role: "contact", name: "Contact label", pill: true });
    if (phone) lines.push({ t: phone, size: fitFontSize(phone, S * 0.044, S * 0.022, contactW, 0.62, 1), weight: 800, color: theme.bandInk, role: "contact", name: "Phone" });
    if (site) lines.push({ t: site, size: fitFontSize(site, S * 0.026, S * 0.016, contactW, 0.55, 1), weight: 500, color: theme.bandInk, role: "contact", name: "Website" });
  } else {
    lines.push({ t: content.organizationName, size: fitFontSize(content.organizationName, S * 0.03, S * 0.017, contactW, 0.6, 2), weight: 700, color: theme.bandInk, role: "organization_name", name: "Organization name" });
    const sd = [content.schoolName, admission ? null : content.departmentName].filter(Boolean).join(" · ");
    if (sd) lines.push({ t: sd, size: fitFontSize(sd, S * 0.021, S * 0.015, contactW, 0.52, 2), weight: 500, color: withAlpha(theme.bandInk, 0.9), role: "school_department", name: "School & department" });
  }
  if (content.additionalInfo?.trim()) {
    const ai = content.additionalInfo.trim();
    lines.push({ t: ai, size: fitFontSize(ai, S * 0.019, S * 0.014, contactW, 0.52, 2), weight: 500, color: withAlpha(theme.bandInk, 0.88), role: "additional_info", name: "Additional information" });
  }
  const lineH = (l: (typeof lines)[number]) => (l.pill ? l.size * 1.9 : estimateHeight(l.t, l.size, contactW, 0.58, 1.15)) + S * 0.008;
  const cTotal = lines.reduce((a, l) => a + lineH(l), 0);
  let cy = inner.y + Math.max(0, (inner.h - cTotal) / 2);
  for (const l of lines) {
    if (l.pill) {
      const pw = Math.min(contactW, l.t.length * l.size * 0.64 + l.size * 1.8);
      shape("Contact pill", { shape: "rect", left: contactX, top: cy, width: pw, height: l.size * 1.65, rx: l.size * 0.82, fill: withAlpha(theme.bandInk, 0.92) });
      text(l.name, l.role, { text: l.t, left: contactX + l.size * 0.8, top: cy + l.size * 0.28, width: pw - l.size * 1.4, maxHeight: l.size * 1.5, fontFamily: typo.body.family, fontWeight: l.weight, fontSize: Math.round(l.size), fill: theme.band[1], textAlign: "left", lineHeight: 1.1 }, locked);
    } else {
      text(l.name, l.role, { text: l.t, left: contactX, top: cy, width: contactW, maxHeight: lineH(l) * 1.3, fontFamily: l.weight >= 700 ? h.family : typo.body.family, fontWeight: l.weight, fontSize: Math.round(l.size), fill: l.color, textAlign: "left", lineHeight: 1.15 }, locked && (l.role === "contact" || l.role === "organization_name"));
    }
    cy += lineH(l);
  }

  // call to action
  const cta = ctaText(content, brief);
  const cAlignR: Align = qrSide === "left" ? "right" : "left";
  let smallSize = cta.small ? fitFontSize(cta.small.toUpperCase(), S * 0.05, S * 0.02, ctaW, 0.68, 1) : 0;
  let bigSize2 = fitWords(cta.big.toUpperCase(), S * 0.11, S * 0.04, ctaW, 0.74, 1);
  let yearSize = cta.year ? Math.min(S * 0.045, Math.max(S * 0.03, bigSize2 * 0.45)) : S * 0.03;
  const stack = () => (cta.small ? smallSize * 1.05 : 0) + bigSize2 * 0.98 + yearSize * 1.15;
  if (stack() > inner.h) {
    const f = inner.h / stack();
    smallSize = Math.round(smallSize * f);
    bigSize2 = Math.round(bigSize2 * f);
    yearSize = yearSize * f;
  }
  const ctaH = stack();
  let ky = inner.y + (inner.h - ctaH) / 2;
  if (cta.small) {
    text("CTA lead", "cta", { text: cta.small, left: ctaX, top: ky, width: ctaW, maxHeight: smallSize * 1.3, fontFamily: h.family, fontWeight: Math.max(h.weight, 700), fontSize: smallSize, fill: theme.bandInk, textAlign: cAlignR, lineHeight: 1, uppercase: true });
    ky += smallSize * 1.05;
  }
  text("CTA", "cta", { text: cta.big, left: ctaX, top: ky, width: ctaW, maxHeight: bigSize2 * 1.2, fontFamily: h.family, fontWeight: Math.max(h.weight, 800), fontSize: bigSize2, fill: theme.highlight, textAlign: cAlignR, lineHeight: 0.95, uppercase: true });
  ky += bigSize2 * 0.98;
  const sq = yearSize * 0.78;
  const sqGap = sq * 0.22;
  const squaresW = sq * 3 + sqGap * 2;
  const yearW = cta.year ? cta.year.length * yearSize * 0.6 : 0;
  const rowW = yearW + (cta.year ? sq * 0.4 : 0) + squaresW;
  const rowX = cAlignR === "right" ? ctaX + ctaW - rowW : ctaX;
  if (cta.year) {
    text("Year", "cta", { text: cta.year, left: rowX, top: ky, width: yearW + 2, maxHeight: yearSize * 1.3, fontFamily: h.family, fontWeight: 700, fontSize: Math.round(yearSize), fill: theme.bandInk, textAlign: "left", lineHeight: 1 });
  }
  theme.squares.forEach((color, i) => {
    shape("Signature square", { shape: "rect", left: rowX + rowW - squaresW + i * (sq + sqGap), top: ky + yearSize * 0.12, width: sq, height: sq, fill: color });
  });
  } // admission footer: QR, contact and call to action

  /* 8. header: logo lockup (official branding) ---------------------- */
  const logos = [
    branding.organizationLogoUrl && { src: branding.organizationLogoUrl, role: "official_logo" as const, name: "Organization logo" },
    branding.schoolLogoUrl && { src: branding.schoolLogoUrl, role: "school_logo" as const, name: "School logo" },
    branding.departmentLogoUrl && { src: branding.departmentLogoUrl, role: "department_logo" as const, name: "Department logo" },
    ...assets.extraLogos.map((src, i) => ({ src, role: "official_logo" as const, name: `Uploaded logo ${i + 1}` })),
  ].filter(Boolean).slice(0, 4) as { src: string; role: "official_logo" | "school_logo" | "department_logo"; name: string }[];
  const divider = theme.dark ? "rgba(255,255,255,0.45)" : withAlpha(theme.ink, 0.35);
  const pos = branding.logoPosition;
  const placeRow = (total: number) => (pos === "top_left" ? m : pos === "top_right" ? W - m - total : (W - total) / 2);
  if (branding.headerUrl) {
    // the official header banner (university + accreditation lockup) replaces the individual logos
    if (theme.dark) {
      shape("Header card", { shape: "rect", left: m * 0.45, top: headerY - S * 0.022, width: W - m * 0.9, height: headerH + S * 0.044, rx: S * 0.025, fill: "rgba(255,255,255,0.96)", shadow: { color: "rgba(0,0,0,0.25)", blur: 24, offsetX: 0, offsetY: 8 } });
    }
    layers.push({
      id: id(), type: "image", name: "Official header", role: "official_logo", locked,
      props: { src: branding.headerUrl, left: m, top: headerY, width: W - 2 * m, height: headerH, fit: "contain", align: pos === "top_left" ? "left" : pos === "top_right" ? "right" : "center" },
    });
  } else if (logos.length === 1) {
    const lw = headerH * 1.9;
    const tw = Math.min(W * 0.48, W - 2 * m - lw - S * 0.06);
    const total = lw + S * 0.06 + tw;
    const x0 = placeRow(total);
    layers.push({ id: id(), type: "image", name: logos[0].name, role: logos[0].role, locked, props: { src: logos[0].src, left: x0, top: headerY, width: lw, height: headerH, fit: "contain", align: "right" } });
    shape("Header divider", { shape: "rect", left: x0 + lw + S * 0.03, top: headerY + headerH * 0.1, width: Math.max(1.5, S * 0.002), height: headerH * 0.8, fill: divider });
    const on = content.organizationName;
    const os = fitFontSize(on, S * 0.036, S * 0.018, tw, 0.6, 2);
    const sub = content.schoolName ?? "";
    const oh = estimateHeight(on, os, tw, 0.6, 1.1);
    const sh = sub ? S * 0.024 : 0;
    const ty0 = headerY + (headerH - oh - sh) / 2;
    text("Organization name", "organization_name", { text: on, left: x0 + lw + S * 0.06, top: ty0, width: tw, maxHeight: oh * 1.2, fontFamily: h.family, fontWeight: 800, fontSize: os, fill: theme.title, textAlign: "left", lineHeight: 1.1, uppercase: true }, locked);
    if (sub) text("School name", "school_department", { text: sub, left: x0 + lw + S * 0.06, top: ty0 + oh, width: tw, maxHeight: sh * 1.3, fontFamily: typo.body.family, fontWeight: 500, fontSize: Math.round(S * 0.019), fill: theme.muted, textAlign: "left", lineHeight: 1.1, charSpacing: 60 }, locked);
  } else if (logos.length > 1) {
    const g = S * 0.05;
    const lw = Math.min(headerH * 2.3, (W - 2 * m - g * (logos.length - 1)) / logos.length);
    const total = lw * logos.length + g * (logos.length - 1);
    const x0 = placeRow(total);
    logos.forEach((logo, i) => {
      const x = x0 + i * (lw + g);
      layers.push({ id: id(), type: "image", name: logo.name, role: logo.role, locked, props: { src: logo.src, left: x, top: headerY, width: lw, height: headerH, fit: "contain" } });
      if (i > 0) shape("Header divider", { shape: "rect", left: x - g / 2, top: headerY + headerH * 0.1, width: Math.max(1.5, S * 0.002), height: headerH * 0.8, fill: divider });
    });
  } else {
    const on = content.organizationName;
    const os = fitFontSize(on, S * 0.045, S * 0.02, W - 2 * m, 0.62, 2);
    const oh = estimateHeight(on, os, W - 2 * m, 0.62, 1.1);
    const sub = [content.schoolName, admission ? null : content.departmentName].filter(Boolean).join(" · ");
    const align: Align = pos === "top_left" ? "left" : pos === "top_right" ? "right" : "center";
    const ty0 = headerY + (headerH - oh - (sub ? S * 0.03 : 0)) / 2;
    text("Organization name", "organization_name", { text: on, left: m, top: ty0, width: W - 2 * m, maxHeight: oh * 1.2, fontFamily: h.family, fontWeight: 800, fontSize: os, fill: theme.title, textAlign: align, lineHeight: 1.1, uppercase: true }, locked);
    if (sub) text("School & department", "school_department", { text: sub, left: m, top: ty0 + oh + S * 0.004, width: W - 2 * m, maxHeight: S * 0.04, fontFamily: typo.body.family, fontWeight: 500, fontSize: Math.round(S * 0.021), fill: theme.muted, textAlign: align, lineHeight: 1.1, charSpacing: 80 }, locked);
  }

  if (!photo) warnings.push(admission ? "No photograph was added, so the tagline is shown in a colour medallion. Add a photo for a hero image." : "No photograph was added, so the person's initials are shown in a colour medallion. Add a photo for a hero image.");
  return { width: W, height: H, layers, warnings, palette: instPalette(theme) };
}
