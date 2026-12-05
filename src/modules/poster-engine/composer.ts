import type {
  BrandingInput,
  DesignBrief,
  DesignDirection,
  ImageClip,
  PosterAssetsInput,
  PosterContent,
  PosterDocument,
  PosterLayer,
  ShapeProps,
  TextProps,
  ThemePalette,
} from "@/types/poster";
import { THEME_MAP, TYPOGRAPHY, type ThemeDefinition, type TypographySet } from "./catalog";
import { contrastRatio, mix, readableOn, withAlpha } from "./color";
import { buildDecorations } from "./decorations";
import { mulberry32, range, type Rng } from "./random";
import { estimateHeight, fitFontSize } from "./text-metrics";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type ComposeInput = {
  width: number;
  height: number;
  direction: DesignDirection;
  brief: DesignBrief;
  content: PosterContent;
  branding: BrandingInput;
  assets: PosterAssetsInput;
  artworkUrl?: string | null;
};

type Rect = { x: number; y: number; w: number; h: number };
type Region = { x: number; w: number };
type Named<T> = { name: string; props: T };
type ExtraText = { name: string; role: NonNullable<PosterLayer["role"]>; props: TextProps; locked?: boolean };

type Frame = {
  photo?: Rect & { clip: ImageClip; radius?: number; border?: boolean; angle?: number };
  secondaryPhotos?: (Rect & { clip: ImageClip })[];
  fullBleedPhoto?: boolean;
  text: Rect & { align: "left" | "center" | "right"; valign: "top" | "center" | "bottom" };
  /** colour under the main text stack — drives contrast decisions */
  textBg?: string;
  scaffold: Named<ShapeProps>[];
  overlay: Named<ShapeProps>[];
  extraText: ExtraText[];
  nameScale?: number;
  titleOut?: boolean;
  nameOut?: boolean;
  headerRegion?: Region;
  footerRegion?: Region;
  headerBg?: string;
  footerBg?: string;
};

type Ctx = {
  W: number;
  H: number;
  S: number;
  m: number;
  land: boolean;
  top: number;
  bottom: number;
  hasPhoto: boolean;
  secondaryCount: number;
  p: ThemePalette;
  typo: TypographySet;
  rng: Rng;
  content: PosterContent;
  brief: DesignBrief;
};

/* ------------------------------------------------------------------ */
/* Palette                                                             */
/* ------------------------------------------------------------------ */

export function resolvePalette(theme: ThemeDefinition, branding: BrandingInput): ThemePalette {
  const p = { ...theme.palette, background: [...theme.palette.background] };
  if (!theme.brandAware) return p;
  const brand = branding.primaryColor;
  if (p.dark) {
    // tint the dark field with the institution's primary colour
    p.background = p.background.map((c, i) => mix(c, brand, i === 1 ? 0.45 : 0.25));
    if (contrastRatio(branding.accentColor, p.background[1]) > 2.5) p.accent = branding.accentColor;
  } else {
    if (contrastRatio(brand, p.background[0]) > 3) p.accent = brand;
    if (contrastRatio(branding.secondaryColor, p.background[0]) > 3) p.accent2 = branding.secondaryColor;
  }
  return p;
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export function formatDate(iso?: string | null) {
  if (!iso) return null;
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

function ring(cx: number, cy: number, d: number, color: string, width: number, opacity = 1): Named<ShapeProps> {
  return { name: "Photo ring", props: { shape: "ring", left: cx - d / 2, top: cy - d / 2, width: d, height: d, stroke: color, strokeWidth: width, opacity } };
}

function textColorFor(bg: string, p: ThemePalette) {
  return readableOn(bg, [p.text, "#ffffff", "#0b0b12"]);
}

function mutedFor(bg: string, p: ThemePalette) {
  return contrastRatio(p.muted, bg) >= 3 ? p.muted : withAlpha(textColorFor(bg, p), 0.8);
}

function accentFor(bg: string, p: ThemePalette) {
  if (contrastRatio(p.accent, bg) >= 2.2) return p.accent;
  if (contrastRatio(p.accent2, bg) >= 2.2) return p.accent2;
  return textColorFor(bg, p);
}

/* ------------------------------------------------------------------ */
/* Layouts                                                             */
/* ------------------------------------------------------------------ */

function baseFrame(text: Frame["text"]): Frame {
  return { text, scaffold: [], overlay: [], extraText: [] };
}

function titleBlock(c: Ctx, box: Rect, align: "left" | "center" | "right", sizeFactor = 0.075): ExtraText {
  const t = c.typo.heading;
  const size = fitFontSize(c.content.posterTitle, c.S * sizeFactor, c.S * 0.03, box.w, c.typo.widthFactor, 3, t.spacing ?? 0, t.uppercase);
  return {
    name: "Poster title",
    role: "poster_title",
    props: {
      text: c.content.posterTitle, left: box.x, top: box.y, width: box.w, maxHeight: box.h,
      fontFamily: t.family, fontWeight: t.weight, fontStyle: t.italic ? "italic" : "normal",
      fontSize: size, fill: c.p.accent, textAlign: align, lineHeight: 1.05, charSpacing: t.spacing ?? 0, uppercase: t.uppercase,
    },
  };
}

const LAYOUT_BUILDERS: Record<string, (c: Ctx) => Frame> = {
  centered(c) {
    const { W, S, m, top, bottom, land, hasPhoto, p } = c;
    if (land && hasPhoto) {
      const d = Math.min((bottom - top) * 0.82, W * 0.32);
      const x = m * 1.5;
      const y = top + (bottom - top - d) / 2;
      const f = baseFrame({ x: x + d + S * 0.08, y: top, w: W - m * 1.5 - (x + d + S * 0.08), h: bottom - top, align: "left", valign: "center" });
      f.photo = { x, y, w: d, h: d, clip: "circle", border: true };
      f.scaffold.push(ring(x + d / 2, y + d / 2, d * 1.14, p.accent, Math.max(3, S * 0.006), 0.9));
      return f;
    }
    if (hasPhoto) {
      const d = Math.min(S * 0.36, (bottom - top) * 0.38);
      const y = top + S * 0.01;
      const f = baseFrame({ x: m * 1.3, y: y + d + S * 0.05, w: W - m * 2.6, h: bottom - (y + d + S * 0.05), align: "center", valign: "top" });
      f.photo = { x: (W - d) / 2, y, w: d, h: d, clip: "circle", border: true };
      f.scaffold.push(ring(W / 2, y + d / 2, d * 1.13, p.accent, Math.max(3, S * 0.006), 0.95));
      f.scaffold.push(ring(W / 2, y + d / 2, d * 1.26, p.accent2, Math.max(1, S * 0.002), 0.5));
      return f;
    }
    const f = baseFrame({ x: m * 1.5, y: top, w: W - m * 3, h: bottom - top, align: "center", valign: "center" });
    f.nameScale = 1.25;
    return f;
  },

  diagonal(c) {
    const { W, H, S, m, top, bottom, land, hasPhoto, p } = c;
    const bandColor = p.dark ? mix(p.background[1], p.accent, 0.18) : mix(p.background[0], p.accent, 0.12);
    if (land) {
      const f = baseFrame({ x: W * 0.52, y: top, w: W * 0.48 - m, h: bottom - top, align: "left", valign: "center" });
      f.scaffold.push({ name: "Diagonal band", props: { shape: "polygon", left: 0, top: 0, width: W, height: H, points: [{ x: W * 0.46, y: 0 }, { x: W, y: 0 }, { x: W, y: H }, { x: W * 0.32, y: H }], fill: bandColor, opacity: 0.94 } });
      f.scaffold.push({ name: "Diagonal accent", props: { shape: "polygon", left: 0, top: 0, width: W, height: H, points: [{ x: W * 0.44, y: 0 }, { x: W * 0.455, y: 0 }, { x: W * 0.315, y: H }, { x: W * 0.3, y: H }], fill: p.accent, opacity: 1 } });
      if (hasPhoto) f.photo = { x: m, y: top + S * 0.04, w: W * 0.28, h: bottom - top - S * 0.08, clip: "rounded", radius: S * 0.03, border: false };
      f.textBg = bandColor;
      return f;
    }
    const bandTopLeft = H * 0.58;
    const bandTopRight = H * 0.42;
    const f = baseFrame({ x: m, y: bandTopLeft + S * 0.04, w: W - 2 * m, h: bottom - bandTopLeft - S * 0.04, align: "left", valign: "center" });
    f.scaffold.push({ name: "Diagonal band", props: { shape: "polygon", left: 0, top: 0, width: W, height: H, points: [{ x: 0, y: bandTopLeft }, { x: W, y: bandTopRight }, { x: W, y: H }, { x: 0, y: H }], fill: bandColor, opacity: 0.95 } });
    f.scaffold.push({ name: "Diagonal accent", props: { shape: "polygon", left: 0, top: 0, width: W, height: H, points: [{ x: 0, y: bandTopLeft - S * 0.02 }, { x: W, y: bandTopRight - S * 0.02 }, { x: W, y: bandTopRight - S * 0.008 }, { x: 0, y: bandTopLeft - S * 0.008 }], fill: p.accent, opacity: 1 } });
    f.textBg = bandColor;
    f.titleOut = true;
    if (hasPhoto) {
      const px = W * 0.5;
      f.photo = { x: px, y: top, w: W - m - px, h: bandTopRight - top - S * 0.05, clip: "rounded", radius: S * 0.03 };
      f.extraText.push(titleBlock(c, { x: m, y: top + S * 0.02, w: px - m - S * 0.04, h: bandTopLeft - top - S * 0.1 }, "left", 0.085));
    } else {
      f.extraText.push(titleBlock(c, { x: m, y: top + S * 0.04, w: W - 2 * m, h: bandTopRight - top - S * 0.08 }, "left", 0.11));
    }
    return f;
  },

  asymmetric(c) {
    const { W, S, m, top, bottom, land, hasPhoto, p } = c;
    const barW = Math.max(4, S * 0.009);
    if (hasPhoto) {
      const pw = land ? W * 0.34 : W - m - W * 0.54;
      const ph = land ? bottom - top - S * 0.06 : (bottom - top) * 0.62;
      const px = W - m - pw;
      const py = land ? top + S * 0.03 : top + S * 0.04;
      const f = baseFrame({ x: m + barW + S * 0.035, y: top, w: px - (m + barW + S * 0.035) - S * 0.05, h: bottom - top, align: "left", valign: "center" });
      f.scaffold.push({ name: "Offset block", props: { shape: "rect", left: px + S * 0.035, top: py + S * 0.035, width: pw, height: ph, fill: p.accent, opacity: 0.9, rx: pw * 0.5 } });
      f.photo = { x: px, y: py, w: pw, h: ph, clip: "arch" };
      f.scaffold.push({ name: "Accent bar", props: { shape: "rect", left: m, top: top + (bottom - top) * 0.2, width: barW, height: (bottom - top) * 0.6, fill: p.accent } });
      return f;
    }
    const f = baseFrame({ x: m + barW + S * 0.05, y: top, w: (W - 2 * m) * 0.8, h: bottom - top, align: "left", valign: "center" });
    f.scaffold.push({ name: "Accent bar", props: { shape: "rect", left: m, top: top + (bottom - top) * 0.15, width: barW * 1.4, height: (bottom - top) * 0.7, fill: p.accent } });
    f.scaffold.push({ name: "Corner block", props: { shape: "rect", left: W - S * 0.32, top: c.H - S * 0.32, width: S * 0.5, height: S * 0.5, fill: p.accent2, opacity: 0.18, angle: 0 } });
    f.nameScale = 1.2;
    return f;
  },

  split_screen(c) {
    const { W, H, S, m, top, bottom, hasPhoto, p } = c;
    const split = W * 0.5;
    const f = baseFrame({ x: m, y: top, w: split - m - S * 0.05, h: bottom - top, align: "left", valign: "center" });
    f.headerRegion = { x: m, w: split - 2 * m };
    f.footerRegion = { x: m, w: split - 2 * m };
    if (hasPhoto) {
      f.photo = { x: split, y: 0, w: W - split, h: H, clip: "rect" };
      f.overlay.push({ name: "Split edge", props: { shape: "rect", left: split - Math.max(4, S * 0.008), top: 0, width: Math.max(4, S * 0.008), height: H, fill: p.accent } });
    } else {
      f.scaffold.push({ name: "Colour panel", props: { shape: "rect", left: split, top: 0, width: W - split, height: H, fill: { type: "linear", angle: 90, colors: [p.accent, mix(p.accent, p.accent2, 0.6)] } } });
      const word = (c.brief.kicker.split(" ")[0] || c.content.posterTitle).toUpperCase();
      const size = Math.min((H * 0.85) / Math.max(3, word.length) / c.typo.widthFactor, (W - split) * 0.8);
      f.extraText.push({
        name: "Panel word", role: "watermark",
        props: { text: word, left: split + (W - split) / 2 - size * 0.5, top: H - m, width: H * 0.9, angle: -90, fontFamily: c.typo.heading.family, fontWeight: c.typo.heading.weight, fontSize: size, fill: readableOn(p.accent, ["#ffffff", "#0b0b12"]), opacity: 0.9, textAlign: "left", uppercase: true },
      });
    }
    return f;
  },

  editorial_grid(c) {
    const { W, S, m, top, bottom, land, hasPhoto, secondaryCount, p } = c;
    const gap = S * 0.025;
    const f = baseFrame({ x: m, y: top, w: W - 2 * m, h: bottom - top, align: "left", valign: "top" });
    f.scaffold.push({ name: "Rule", props: { shape: "rect", left: m, top: top - S * 0.018, width: W - 2 * m, height: Math.max(2, S * 0.003), fill: p.text, opacity: 0.6 } });
    const gridW = W - 2 * m;
    const mainW = land ? gridW * 0.4 : gridW * 0.62;
    const mainH = land ? bottom - top : (bottom - top) * 0.44;
    const sideX = m + mainW + gap;
    const sideW = land ? mainW * 0.45 : gridW - mainW - gap;
    if (hasPhoto) {
      f.photo = { x: m, y: top, w: mainW, h: mainH, clip: "rect" };
    } else {
      f.scaffold.push({ name: "Initials block", props: { shape: "rect", left: m, top, width: mainW, height: mainH, fill: p.accent } });
      const initials = c.content.personName.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
      f.extraText.push({ name: "Initials", role: "watermark", props: { text: initials, left: m, top: top + mainH * 0.12, width: mainW, fontFamily: c.typo.heading.family, fontWeight: c.typo.heading.weight, fontSize: mainH * 0.62, fill: readableOn(p.accent, ["#ffffff", "#0b0b12"]), textAlign: "center", lineHeight: 1 } });
    }
    if (secondaryCount > 0 && hasPhoto) {
      const n = Math.min(2, secondaryCount);
      const h = (mainH - gap * (n - 1)) / n;
      f.secondaryPhotos = Array.from({ length: n }, (_, i) => ({ x: sideX, y: top + i * (h + gap), w: sideW, h, clip: "rect" as const }));
    } else {
      f.titleOut = true;
      f.extraText.push(titleBlock(c, { x: sideX, y: top, w: sideW, h: mainH }, "left", 0.07));
    }
    if (land) {
      const tx = sideX + sideW + gap * 2;
      f.text = { x: tx, y: top, w: W - m - tx, h: bottom - top, align: "left", valign: "center" };
    } else {
      f.text = { x: m, y: top + mainH + S * 0.04, w: gridW, h: bottom - (top + mainH + S * 0.04), align: "left", valign: "top" };
    }
    return f;
  },

  large_typography(c) {
    const { W, H, S, m, top, bottom, land, hasPhoto, p } = c;
    const word = (c.content.personName.split(/\s+/)[0] || c.content.posterTitle).toUpperCase();
    const size = Math.min((W * 1.05) / Math.max(2, word.length) / c.typo.widthFactor, H * 0.34);
    const f = baseFrame({ x: m, y: top + (bottom - top) * (land ? 0.25 : 0.38), w: W - 2 * m, h: (bottom - top) * (land ? 0.75 : 0.62), align: "left", valign: "bottom" });
    f.extraText.push({
      name: "Display word", role: "watermark",
      props: { text: word, left: -S * 0.02, top: top - size * 0.12, width: W * 1.2, fontFamily: c.typo.heading.family, fontWeight: c.typo.heading.weight, fontSize: size, fill: p.accent, opacity: p.dark ? 0.16 : 0.12, textAlign: "left", lineHeight: 0.9, uppercase: true },
    });
    if (hasPhoto) {
      const d = land ? (bottom - top) * 0.62 : S * 0.36;
      const x = W - m - d;
      const y = land ? top + (bottom - top - d) / 2 : top + size * 0.62;
      f.photo = { x, y, w: d, h: d, clip: "circle", border: true };
      f.scaffold.push(ring(x + d / 2, y + d / 2, d * 1.12, p.accent2, Math.max(2, S * 0.004), 0.8));
      if (land) f.text.w = x - m - S * 0.06;
    }
    f.nameScale = 1.15;
    return f;
  },

  portrait_focus(c) {
    const { W, S, m, top, bottom, land, p } = c;
    const bg = p.background[1];
    if (land) {
      const pw = W * 0.42;
      const f = baseFrame({ x: m + pw + S * 0.06, y: top, w: W - m - (m + pw + S * 0.06), h: bottom - top, align: "left", valign: "center" });
      f.photo = { x: m, y: top, w: pw, h: bottom - top, clip: "rounded", radius: S * 0.035 };
      return f;
    }
    const ph = (bottom - top) * 0.58;
    const f = baseFrame({ x: m * 1.2, y: top + ph * 0.8, w: W - m * 2.4, h: bottom - (top + ph * 0.8), align: "center", valign: "top" });
    f.photo = { x: m, y: top, w: W - 2 * m, h: ph, clip: "rounded", radius: S * 0.04 };
    f.overlay.push({ name: "Photo fade", props: { shape: "rect", left: m, top: top + ph * 0.45, width: W - 2 * m, height: ph * 0.55 + 1, rx: S * 0.04, fill: { type: "linear", angle: 90, colors: [withAlpha(bg, 0), withAlpha(bg, 0.96)] } } });
    f.textBg = bg;
    return f;
  },

  magazine_cover(c) {
    const { W, H, S, m, top, bottom, hasPhoto, p } = c;
    const mastBox = { x: m, y: top - S * 0.01, w: W - 2 * m, h: S * 0.2 };
    const t = c.typo.heading;
    const mastSize = fitFontSize(c.content.posterTitle.toUpperCase(), S * 0.16, S * 0.05, mastBox.w, c.typo.widthFactor, 1, t.spacing ?? 0, true);
    const f = baseFrame({ x: m, y: top + mastSize * 1.3, w: W * 0.78, h: bottom - (top + mastSize * 1.3), align: "left", valign: "bottom" });
    f.titleOut = true;
    if (hasPhoto) {
      f.fullBleedPhoto = true;
      f.photo = { x: 0, y: 0, w: W, h: H, clip: "rect" };
      f.overlay.push({ name: "Masthead shade", props: { shape: "rect", left: 0, top: 0, width: W, height: H * 0.34, fill: { type: "linear", angle: 90, colors: ["rgba(0,0,0,0.72)", "rgba(0,0,0,0)"] } } });
      f.overlay.push({ name: "Cover shade", props: { shape: "rect", left: 0, top: H * 0.4, width: W, height: H * 0.6, fill: { type: "linear", angle: 90, colors: ["rgba(0,0,0,0)", "rgba(0,0,0,0.88)"] } } });
      f.textBg = "#000000";
      f.headerBg = "#000000";
      f.footerBg = "#000000";
    } else {
      f.scaffold.push({ name: "Cover block", props: { shape: "rect", left: m, top: H * 0.42, width: S * 0.03, height: (bottom - H * 0.42) * 0.9, fill: p.accent } });
      f.text.x = m + S * 0.07;
    }
    const mastColor = hasPhoto ? "#ffffff" : p.accent;
    f.extraText.push({
      name: "Masthead", role: "poster_title",
      props: { text: c.content.posterTitle, left: mastBox.x, top: mastBox.y, width: mastBox.w, maxHeight: mastBox.h, fontFamily: t.family, fontWeight: t.weight, fontStyle: t.italic ? "italic" : "normal", fontSize: mastSize, fill: mastColor, textAlign: "left", lineHeight: 0.95, charSpacing: t.spacing ?? 0, uppercase: true },
    });
    return f;
  },

  floating_elements(c) {
    const { W, S, m, top, bottom, land, hasPhoto, p, rng } = c;
    const cardFill = p.dark ? "rgba(255,255,255,0.10)" : "rgba(255,255,255,0.78)";
    const d = hasPhoto ? (land ? (bottom - top) * 0.55 : S * 0.3) : 0;
    const card: Rect = land
      ? { x: m + d * 0.55, y: top, w: W - m - (m + d * 0.55), h: bottom - top }
      : { x: m * 1.3, y: top + d * 0.5, w: W - m * 2.6, h: bottom - (top + d * 0.5) };
    const f = baseFrame(
      land
        ? { x: card.x + d * 0.55 + S * 0.05, y: card.y + S * 0.04, w: card.w - d * 0.55 - S * 0.1, h: card.h - S * 0.08, align: "left", valign: "center" }
        : { x: card.x + S * 0.05, y: card.y + (d ? d * 0.55 + S * 0.03 : S * 0.05), w: card.w - S * 0.1, h: card.h - (d ? d * 0.55 + S * 0.06 : S * 0.1), align: "center", valign: "center" },
    );
    // floating orbs behind the card
    for (let i = 0; i < 5; i++) {
      const od = range(rng, 0.08, 0.2) * S;
      const edge = i % 2 === 0;
      f.scaffold.push({
        name: "Floating orb",
        props: {
          shape: "circle", left: edge ? card.x - od * 0.5 + range(rng, -10, 10) : card.x + card.w - od * 0.5, top: card.y + range(rng, 0, 1) * card.h - od / 2,
          width: od, height: od, opacity: 0.95,
          fill: { type: "linear", angle: 45, colors: [p.accent, p.accent2] },
        },
      });
    }
    f.scaffold.push({ name: "Glass card", props: { shape: "rect", left: card.x, top: card.y, width: card.w, height: card.h, rx: S * 0.04, fill: cardFill, stroke: "rgba(255,255,255,0.35)", strokeWidth: 2, shadow: { color: "rgba(0,0,0,0.25)", blur: 40, offsetX: 0, offsetY: 18 } } });
    if (hasPhoto) {
      const px = land ? m : (W - d) / 2;
      const py = land ? top + (bottom - top - d) / 2 : top;
      f.photo = { x: px, y: py, w: d, h: d, clip: "circle", border: true };
    }
    f.textBg = p.dark ? mix(p.background[1], "#ffffff", 0.1) : "#ffffff";
    return f;
  },

  geometric_frame(c) {
    const { W, H, S, m, top, bottom, land, hasPhoto, p } = c;
    const inset = m * 0.5;
    const f = baseFrame({ x: m * 1.4, y: top, w: W - m * 2.8, h: bottom - top, align: "center", valign: "center" });
    f.scaffold.push({ name: "Frame", props: { shape: "rect", left: inset, top: inset, width: W - inset * 2, height: H - inset * 2, stroke: p.accent, strokeWidth: Math.max(2, S * 0.004), fill: undefined } });
    f.scaffold.push({ name: "Inner frame", props: { shape: "rect", left: inset + S * 0.018, top: inset + S * 0.018, width: W - (inset + S * 0.018) * 2, height: H - (inset + S * 0.018) * 2, stroke: p.accent, strokeWidth: 1, opacity: 0.5, fill: undefined } });
    const dm = S * 0.03;
    for (const [x, y] of [[inset, inset], [W - inset, inset], [inset, H - inset], [W - inset, H - inset]]) {
      f.scaffold.push({ name: "Corner ornament", props: { shape: "rect", left: x, top: y - dm * 0.7, width: dm, height: dm, angle: 45, fill: p.accent } });
    }
    if (hasPhoto) {
      if (land) {
        const d = (bottom - top) * 0.8;
        f.photo = { x: m * 1.4, y: top + (bottom - top - d) / 2, w: d, h: d, clip: "hexagon", border: true };
        f.text = { x: m * 1.4 + d + S * 0.06, y: top, w: W - m * 1.4 - (m * 1.4 + d + S * 0.06), h: bottom - top, align: "left", valign: "center" };
      } else {
        const d = Math.min(S * 0.34, (bottom - top) * 0.36);
        f.photo = { x: (W - d) / 2, y: top + S * 0.01, w: d, h: d, clip: "hexagon", border: true };
        f.text = { x: m * 1.4, y: top + d + S * 0.05, w: W - m * 2.8, h: bottom - (top + d + S * 0.05), align: "center", valign: "top" };
      }
    } else {
      f.nameScale = 1.2;
    }
    return f;
  },

  layered(c) {
    const { W, S, m, top, bottom, land, hasPhoto, p } = c;
    if (!hasPhoto) {
      const f = baseFrame({ x: m, y: top, w: W - 2 * m, h: bottom - top, align: "left", valign: "center" });
      for (let i = 0; i < 3; i++) {
        f.scaffold.push({ name: "Layer card", props: { shape: "rect", left: W * 0.55 + i * S * 0.04, top: top + i * S * 0.05, width: W * 0.4, height: (bottom - top) * 0.32, angle: -6 + i * 5, rx: S * 0.02, fill: [p.accent, p.accent2, mix(p.accent, p.background[1], 0.5)][i], opacity: 0.5 - i * 0.12 } });
      }
      f.nameScale = 1.15;
      return f;
    }
    const pw = land ? W * 0.36 : W * 0.52;
    const ph = land ? (bottom - top) * 0.8 : (bottom - top) * 0.5;
    const px = m + S * 0.02;
    const py = top + S * 0.04;
    const f = baseFrame(
      land
        ? { x: px + pw + S * 0.1, y: top, w: W - m - (px + pw + S * 0.1), h: bottom - top, align: "left", valign: "center" }
        : { x: m, y: py + ph + S * 0.08, w: W - 2 * m, h: bottom - (py + ph + S * 0.08), align: "left", valign: "top" },
    );
    f.scaffold.push({ name: "Layer back", props: { shape: "rect", left: px + S * 0.05, top: py - S * 0.02, width: pw, height: ph, angle: 5, rx: S * 0.015, fill: p.accent2, opacity: 0.55 } });
    f.scaffold.push({ name: "Layer mid", props: { shape: "rect", left: px + S * 0.03, top: py + S * 0.025, width: pw, height: ph, angle: 2.5, rx: S * 0.015, fill: p.accent, opacity: 0.9 } });
    f.photo = { x: px, y: py, w: pw, h: ph, clip: "rounded", radius: S * 0.015, angle: -2, border: true };
    if (!land) {
      f.titleOut = true;
      const tx = px + pw + S * 0.09;
      f.extraText.push(titleBlock(c, { x: tx, y: py + S * 0.02, w: W - m - tx, h: ph }, "left", 0.07));
    }
    return f;
  },

  dynamic_typography(c) {
    const { W, S, m, top, bottom, hasPhoto, p, typo } = c;
    const words = c.content.personName.split(/\s+/).filter(Boolean);
    const f = baseFrame({ x: m, y: top, w: W - 2 * m, h: bottom - top, align: "left", valign: "bottom" });
    f.nameOut = true;
    const d = hasPhoto ? S * 0.26 : 0;
    const availW = W - 2 * m - (hasPhoto ? d * 0.6 : 0);
    let y = top + S * 0.03;
    words.slice(0, 4).forEach((word, i) => {
      const size = fitFontSize(word.toUpperCase(), S * 0.17, S * 0.06, availW, typo.widthFactor, 1, 0, true);
      f.extraText.push({
        name: `Name word ${i + 1}`, role: "person_name",
        props: { text: word, left: m + (i % 2) * S * 0.06, top: y, width: availW, angle: -4, fontFamily: i % 2 ? typo.heading.family : typo.name_.family, fontWeight: i % 2 ? typo.heading.weight : typo.name_.weight, fontStyle: i % 2 && typo.heading.italic ? "italic" : "normal", fontSize: size, fill: i % 2 ? p.accent : p.text, uppercase: true, lineHeight: 0.95, textAlign: "left" },
      });
      y += size * 1.0;
    });
    for (let i = 0; i < 3; i++) {
      f.scaffold.push({ name: "Speed stripe", props: { shape: "rect", left: -W * 0.1, top: y + S * 0.02 + i * S * 0.022, width: W * (0.55 - i * 0.12), height: Math.max(3, S * 0.008), angle: -4, fill: i === 0 ? p.accent : p.accent2, opacity: 0.9 - i * 0.2 } });
    }
    if (hasPhoto) {
      f.photo = { x: W - m - d, y: top, w: d, h: d, clip: "circle", border: true };
      f.scaffold.push(ring(W - m - d / 2, top + d / 2, d * 1.15, p.accent, Math.max(3, S * 0.006), 0.9));
    }
    f.text = { x: m, y: y + S * 0.1, w: W - 2 * m, h: bottom - (y + S * 0.1), align: "left", valign: "top" };
    return f;
  },
};

/* ------------------------------------------------------------------ */
/* Text stack                                                          */
/* ------------------------------------------------------------------ */

type Block = {
  name: string;
  role: NonNullable<PosterLayer["role"]>;
  text: string;
  family: string;
  weight: number;
  italic?: boolean;
  size: number;
  minSize: number;
  color: string;
  uppercase?: boolean;
  spacing?: number;
  lineHeight: number;
  widthFactor: number;
  gapAfter: number;
  maxLines: number;
  divider?: boolean;
};

function buildStack(c: Ctx, frame: Frame): Block[] {
  const { S, typo, content, brief } = c;
  const bg = frame.textBg ?? c.p.background[1];
  const text = textColorFor(bg, c.p);
  const muted = mutedFor(bg, c.p);
  const accent = accentFor(bg, c.p);
  const nameScale = frame.nameScale ?? 1;
  const blocks: Block[] = [];
  const add = (b: Omit<Block, "minSize"> & { minSize?: number }) => {
    if (b.text && b.text.trim()) blocks.push({ minSize: b.size * 0.45, ...b, text: b.text.trim() });
  };

  const showKicker = !norm(content.posterTitle).includes(norm(brief.kicker)) && !norm(brief.kicker).includes(norm(content.posterTitle));
  if (showKicker) add({ name: "Kicker", role: "kicker", text: brief.kicker, family: typo.kicker.family, weight: typo.kicker.weight, size: S * 0.026, color: accent, uppercase: true, spacing: typo.kicker.spacing, lineHeight: 1.2, widthFactor: 0.6, gapAfter: S * 0.014, maxLines: 1 });
  if (!frame.titleOut) add({ name: "Poster title", role: "poster_title", text: content.posterTitle, family: typo.heading.family, weight: typo.heading.weight, italic: typo.heading.italic, size: S * 0.05, color: accent, uppercase: typo.heading.uppercase, spacing: typo.heading.spacing, lineHeight: 1.08, widthFactor: typo.widthFactor, gapAfter: S * 0.02, maxLines: 2 });
  if (!frame.nameOut) add({ name: "Person name", role: "person_name", text: content.personName, family: typo.name_.family, weight: typo.name_.weight, italic: typo.name_.italic, size: S * 0.088 * nameScale, color: text, uppercase: typo.name_.uppercase, spacing: typo.name_.spacing, lineHeight: 1.02, widthFactor: typo.widthFactor, gapAfter: S * 0.012, maxLines: 2 });
  add({ name: "Designation", role: "designation", text: content.designation ?? "", family: typo.body.family, weight: Math.max(500, typo.body.weight), size: S * 0.03, color: muted, lineHeight: 1.2, widthFactor: 0.52, gapAfter: S * 0.026, maxLines: 2 });
  blocks.push({ name: "Divider", role: "decoration", text: "", family: "", weight: 0, size: Math.max(3, S * 0.005), minSize: 3, color: accent, lineHeight: 1, widthFactor: 0, gapAfter: S * 0.026, maxLines: 1, divider: true });
  add({ name: "Achievement", role: "achievement_title", text: content.achievementTitle, family: typo.heading.family, weight: typo.heading.weight, italic: typo.heading.italic, size: S * 0.044, color: text, uppercase: false, lineHeight: 1.12, widthFactor: typo.widthFactor * 0.95, gapAfter: S * 0.016, maxLines: 3 });
  add({ name: "Description", role: "achievement_description", text: content.achievementDescription ?? "", family: typo.body.family, weight: typo.body.weight, size: S * 0.026, color: muted, lineHeight: 1.35, widthFactor: 0.5, gapAfter: S * 0.02, maxLines: 6 });
  const meta = [content.awardName, content.eventName, formatDate(content.achievementDate)].filter(Boolean).join("   •   ");
  add({ name: "Award · Event · Date", role: "award", text: meta, family: typo.kicker.family, weight: 600, size: S * 0.024, color: accent, uppercase: false, spacing: 40, lineHeight: 1.3, widthFactor: 0.56, gapAfter: S * 0.018, maxLines: 3 });
  if (brief.appreciationLine) add({ name: "Appreciation line", role: "appreciation_line", text: brief.appreciationLine, family: typo.body.family, weight: typo.body.weight, italic: true, size: S * 0.025, color: text, lineHeight: 1.3, widthFactor: 0.5, gapAfter: S * 0.014, maxLines: 3 });
  add({ name: "Additional information", role: "additional_info", text: content.additionalInfo ?? "", family: typo.body.family, weight: typo.body.weight, size: S * 0.021, color: muted, lineHeight: 1.3, widthFactor: 0.5, gapAfter: 0, maxLines: 3 });
  return blocks;
}

function blockHeight(b: Block, scale: number, width: number) {
  if (b.divider) return b.size;
  const size = Math.max(b.minSize, b.size * scale);
  return estimateHeight(b.text, size, width, b.widthFactor, b.lineHeight, b.spacing ?? 0, b.uppercase);
}

function layoutStack(blocks: Block[], box: Frame["text"], warnings: string[]): { block: Block; y: number; size: number; h: number }[] {
  let scale = 1.15;
  const total = (s: number) => blocks.reduce((acc, b, i) => acc + blockHeight(b, s, box.w) + (i < blocks.length - 1 ? b.gapAfter * Math.min(1, s) : 0), 0);
  while (scale > 0.5 && total(scale) > box.h) scale -= 0.04;
  // drop the least important blocks if the text still doesn't fit
  const droppable: PosterLayer["role"][] = ["additional_info", "appreciation_line", "achievement_description"];
  let working = blocks;
  for (const role of droppable) {
    const t = working.reduce((acc, b) => acc + blockHeight(b, scale, box.w) + b.gapAfter * Math.min(1, scale), 0);
    if (t <= box.h) break;
    const victim = working.find((b) => b.role === role);
    if (victim) {
      working = working.filter((b) => b !== victim);
      warnings.push(`"${victim.name}" did not fit this composition and was left out; add it back in the editor if needed.`);
    }
  }
  const heights = working.map((b) => blockHeight(b, scale, box.w));
  const gaps = working.map((b, i) => (i < working.length - 1 ? b.gapAfter * Math.min(1, scale) : 0));
  const sum = heights.reduce((a, b) => a + b, 0) + gaps.reduce((a, b) => a + b, 0);
  let y = box.valign === "top" ? box.y : box.valign === "bottom" ? box.y + box.h - sum : box.y + (box.h - sum) / 2;
  y = Math.max(box.y, y);
  return working.map((b, i) => {
    const out = { block: b, y, size: b.divider ? b.size : Math.max(b.minSize, b.size * scale), h: heights[i] };
    y += heights[i] + gaps[i];
    return out;
  });
}

/* ------------------------------------------------------------------ */
/* Compose                                                             */
/* ------------------------------------------------------------------ */

export function composePoster(input: ComposeInput): PosterDocument & { warnings: string[]; palette: ThemePalette } {
  const { width: W, height: H, direction, brief, content, branding, assets } = input;
  const theme = THEME_MAP[direction.themeKey];
  const typo = TYPOGRAPHY[direction.typographyKey];
  if (!theme || !typo) throw new Error(`Unknown design direction ${direction.signature}`);
  const p = resolvePalette(theme, branding);
  const rng = mulberry32(direction.seed);
  const S = Math.min(W, H);
  const m = S * 0.065;
  const warnings: string[] = [];

  const logos = [
    branding.organizationLogoUrl && { src: branding.organizationLogoUrl, role: "official_logo" as const, name: "Organization logo" },
    branding.schoolLogoUrl && { src: branding.schoolLogoUrl, role: "school_logo" as const, name: "School logo" },
    branding.departmentLogoUrl && { src: branding.departmentLogoUrl, role: "department_logo" as const, name: "Department logo" },
    ...assets.extraLogos.map((src, i) => ({ src, role: "official_logo" as const, name: `Uploaded logo ${i + 1}` })),
  ].filter(Boolean).slice(0, 4) as { src: string; role: "official_logo" | "school_logo" | "department_logo"; name: string }[];

  const footerLogos = branding.logoPosition === "bottom_footer" && logos.length > 0;
  const headerH = S * 0.085;
  const footerH = footerLogos ? S * 0.085 : S * 0.05;
  const top = m + headerH + S * 0.035;
  const bottom = H - m - footerH - S * 0.025;

  const primaryPhoto = assets.personPhotos[0] ?? assets.achievementPhotos[0] ?? assets.eventPhotos[0] ?? null;
  const secondary = [...assets.personPhotos.slice(1), ...assets.achievementPhotos, ...assets.eventPhotos, ...assets.supportingPhotos].filter((s) => s !== primaryPhoto);

  const ctx: Ctx = { W, H, S, m, land: W > H * 1.1, top, bottom, hasPhoto: !!primaryPhoto, secondaryCount: secondary.length, p, typo, rng, content, brief };
  const layoutKey = LAYOUT_BUILDERS[direction.layoutKey] && !(direction.layoutKey === "portrait_focus" && !primaryPhoto) ? direction.layoutKey : "centered";
  const frame = LAYOUT_BUILDERS[layoutKey](ctx);

  const layers: PosterLayer[] = [];
  let n = 0;
  const id = () => `layer-${++n}`;

  // 1. background (+ AI artwork with a legibility wash)
  layers.push({
    id: id(), type: "background", name: "Background", role: "background",
    props: {
      fill: { type: "linear", angle: 90 + range(rng, -35, 35), colors: p.background },
      imageUrl: input.artworkUrl ?? null,
      overlay: input.artworkUrl ? { type: "linear", angle: 90, colors: [withAlpha(p.background[0], 0.55), withAlpha(p.background[1], 0.35), withAlpha(p.background[2], 0.75)] } : null,
      overlayOpacity: 1,
    },
  });

  // 2. full-bleed photo sits directly on the background
  if (frame.photo && frame.fullBleedPhoto && primaryPhoto) {
    layers.push({ id: id(), type: "image", name: "Person photo", role: "person_photo", props: { src: primaryPhoto, left: frame.photo.x, top: frame.photo.y, width: frame.photo.w, height: frame.photo.h, fit: "cover", clip: "rect" } });
  }

  // 3. procedural elements (skipped under a full-bleed photo to keep the face clean)
  if (!frame.fullBleedPhoto) {
    for (const d of buildDecorations(direction.elements, W, H, p, rng)) layers.push({ id: id(), type: "shape", name: d.name, role: "decoration", props: d.props });
  }

  // 4. layout scaffold
  for (const s of frame.scaffold) layers.push({ id: id(), type: "shape", name: s.name, role: "decoration", props: s.props });

  // 5. photos
  if (frame.photo && !frame.fullBleedPhoto && primaryPhoto) {
    const ph = frame.photo;
    layers.push({
      id: id(), type: "image", name: "Person photo", role: "person_photo",
      props: {
        src: primaryPhoto, left: ph.x, top: ph.y, width: ph.w, height: ph.h, angle: ph.angle, fit: "cover", clip: ph.clip, radius: ph.radius,
        borderColor: ph.border ? p.accent : undefined, borderWidth: ph.border ? Math.max(3, S * 0.006) : undefined,
        shadow: p.dark ? { color: "rgba(0,0,0,0.45)", blur: 30, offsetX: 0, offsetY: 14 } : { color: "rgba(15,23,42,0.18)", blur: 24, offsetX: 0, offsetY: 10 },
      },
    });
  }
  frame.secondaryPhotos?.forEach((sp, i) => {
    if (!secondary[i]) return;
    layers.push({ id: id(), type: "image", name: `Supporting photo ${i + 1}`, role: "supporting_photo", props: { src: secondary[i], left: sp.x, top: sp.y, width: sp.w, height: sp.h, fit: "cover", clip: sp.clip } });
  });

  // 6. overlays (fades / shades above photos)
  for (const s of frame.overlay) layers.push({ id: id(), type: "shape", name: s.name, role: "decoration", props: s.props });

  // 7. extra display text
  for (const t of frame.extraText) layers.push({ id: id(), type: "text", name: t.name, role: t.role, locked: t.locked, props: t.props });

  // 8. main text stack
  for (const { block, y, size, h } of layoutStack(buildStack(ctx, frame), frame.text, warnings)) {
    if (block.divider) {
      const w = Math.min(frame.text.w * 0.22, S * 0.14);
      const x = frame.text.align === "center" ? frame.text.x + (frame.text.w - w) / 2 : frame.text.align === "right" ? frame.text.x + frame.text.w - w : frame.text.x;
      layers.push({ id: id(), type: "shape", name: "Divider", role: "decoration", props: { shape: "rect", left: x, top: y, width: w, height: size, fill: block.color } });
      continue;
    }
    layers.push({
      id: id(), type: "text", name: block.name, role: block.role,
      props: {
        text: block.text, left: frame.text.x, top: y, width: frame.text.w, maxHeight: h * 1.3,
        fontFamily: block.family, fontWeight: block.weight, fontStyle: block.italic ? "italic" : "normal", fontSize: Math.round(size),
        fill: block.color, textAlign: frame.text.align, lineHeight: block.lineHeight, charSpacing: block.spacing ?? 0, uppercase: block.uppercase,
      },
    });
  }

  // 9. header — logos + organization name (official branding, lockable)
  const headerRegion = frame.headerRegion ?? { x: m, w: W - 2 * m };
  const headerBg = frame.headerBg ?? p.background[0];
  const headerText = textColorFor(headerBg, p);
  const logoH = headerH * 0.82;
  const logoW = logoH * 2.4;
  const logoGap = S * 0.02;
  const placeLogos = (y: number, region: Region, position: BrandingInput["logoPosition"]) => {
    const count = logos.length;
    const total = count * logoW + (count - 1) * logoGap;
    const x0 = position === "top_right" ? region.x + region.w - total : position === "top_left" ? region.x : region.x + (region.w - total) / 2;
    const align = position === "top_right" ? "right" : position === "top_left" ? "left" : "center";
    logos.forEach((logo, i) => {
      layers.push({
        id: id(), type: "image", name: logo.name, role: logo.role, locked: branding.brandingLocked,
        props: { src: logo.src, left: x0 + i * (logoW + logoGap), top: y, width: logoW, height: logoH, fit: "contain", align: count === 1 ? align : "center" },
      });
    });
    return { x0, total };
  };

  const orgLine = content.organizationName;
  const subLine = [content.schoolName, content.departmentName].filter(Boolean).join("  •  ");
  const orgFont = typo.kicker.family;
  if (logos.length > 0 && !footerLogos) {
    const { x0, total } = placeLogos(m, headerRegion, branding.logoPosition);
    if (branding.logoPosition !== "top_center") {
      const textX = branding.logoPosition === "top_left" ? x0 + total + S * 0.03 : headerRegion.x;
      const textW = headerRegion.w - total - S * 0.03;
      if (textW > S * 0.18) {
        layers.push({ id: id(), type: "text", name: "Organization name", role: "organization_name", locked: branding.brandingLocked, props: { text: orgLine, left: textX, top: m + headerH * 0.12, width: textW, maxHeight: headerH * 0.9, fontFamily: orgFont, fontWeight: 700, fontSize: fitFontSize(orgLine, S * 0.024, S * 0.014, textW, 0.6, 2), fill: headerText, textAlign: branding.logoPosition === "top_left" ? "right" : "left", lineHeight: 1.15, charSpacing: 60, uppercase: true } });
      }
    }
  } else {
    // no header logos → organization name carries the header
    const w = headerRegion.w;
    layers.push({ id: id(), type: "text", name: "Organization name", role: "organization_name", locked: branding.brandingLocked, props: { text: orgLine, left: headerRegion.x, top: m + headerH * 0.15, width: w, maxHeight: headerH, fontFamily: orgFont, fontWeight: 700, fontSize: fitFontSize(orgLine, S * 0.03, S * 0.016, w, 0.6, 2), fill: headerText, textAlign: frame.text.align === "center" || frame.headerRegion ? (frame.headerRegion ? "left" : "center") : "left", lineHeight: 1.15, charSpacing: 80, uppercase: true } });
  }

  // 10. footer — school/department line, or footer logos
  const footerRegion = frame.footerRegion ?? { x: m, w: W - 2 * m };
  const footerBg = frame.footerBg ?? p.background[2];
  if (footerLogos) {
    placeLogos(H - m - footerH * 0.9, footerRegion, "top_center");
  }
  const footerLine = footerLogos || branding.logoPosition === "top_center" ? [orgLine, subLine].filter(Boolean).join("  •  ") : subLine;
  if (footerLine) {
    const fy = footerLogos ? H - m - footerH - S * 0.035 : H - m - footerH * 0.75;
    layers.push({ id: id(), type: "shape", name: "Footer rule", role: "decoration", props: { shape: "rect", left: footerRegion.x + footerRegion.w * 0.35, top: fy - S * 0.014, width: footerRegion.w * 0.3, height: 1.5, fill: accentFor(footerBg, p), opacity: 0.7 } });
    layers.push({ id: id(), type: "text", name: "School & department", role: "school_department", locked: branding.brandingLocked && footerLine.includes(orgLine), props: { text: footerLine, left: footerRegion.x, top: fy, width: footerRegion.w, maxHeight: S * 0.06, fontFamily: typo.body.family, fontWeight: 500, fontSize: fitFontSize(footerLine, S * 0.02, S * 0.013, footerRegion.w, 0.52, 2), fill: mutedFor(footerBg, p), textAlign: "center", lineHeight: 1.2, charSpacing: 40 } });
  }

  if (!primaryPhoto && direction.layoutKey === "portrait_focus") warnings.push("No photograph was supplied, so a centered composition was used instead of Portrait Focus.");
  return { width: W, height: H, layers, warnings, palette: p };
}
