/**
 * Fabric.js renderer for the renderer-agnostic PosterLayer model.
 * Browser-only: import dynamically from client components.
 *
 * One renderer serves previews, the editor and exports, so what users approve is
 * exactly what they download.
 */
import {
  Ellipse,
  FabricImage,
  type FabricObject,
  Gradient,
  Group,
  Path,
  Polygon,
  Rect,
  Shadow,
  StaticCanvas,
  Textbox,
  Triangle,
} from "fabric";
import type { Fill, ImageProps, PosterDocument, PosterLayer, ShadowSpec, ShapeProps, TextProps } from "@/types/poster";

export type LayerMeta = { id: string; type: PosterLayer["type"]; name: string; role?: PosterLayer["role"]; locked?: boolean; props: PosterLayer["props"] };
export type MetaObject = FabricObject & { __layer?: LayerMeta; __part?: "image" | "border" | "backing" };

const ORIGIN = { originX: "left" as const, originY: "top" as const };

/* ------------------------------------------------------------------ */
/* Fonts                                                               */
/* ------------------------------------------------------------------ */

export async function loadFontsFor(layers: PosterLayer[]) {
  if (typeof document === "undefined" || !document.fonts) return;
  const specs = new Set<string>();
  for (const l of layers) {
    if (l.type !== "text") continue;
    const p = l.props;
    specs.add(`${p.fontStyle === "italic" ? "italic " : ""}${p.fontWeight ?? 400} 48px "${p.fontFamily}"`);
  }
  await Promise.all([...specs].map((s) => document.fonts.load(s).catch(() => undefined)));
}

/* ------------------------------------------------------------------ */
/* Style helpers                                                       */
/* ------------------------------------------------------------------ */

export function toFabricFill(fill: Fill | undefined, w: number, h: number): string | Gradient<"linear" | "radial"> | undefined {
  if (!fill) return undefined;
  if (typeof fill === "string") return fill;
  const n = fill.colors.length;
  const colorStops = fill.colors.map((color, i) => ({ offset: fill.stops?.[i] ?? (n === 1 ? 0 : i / (n - 1)), color }));
  if (fill.type === "radial") {
    return new Gradient({ type: "radial", coords: { x1: w / 2, y1: h / 2, x2: w / 2, y2: h / 2, r1: 0, r2: Math.max(w, h) / 2 }, colorStops });
  }
  const a = ((fill.angle ?? 90) * Math.PI) / 180;
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  // project the box onto the gradient direction so the ramp spans the full shape
  const half = (Math.abs(dx) * w + Math.abs(dy) * h) / 2;
  const cx = w / 2;
  const cy = h / 2;
  return new Gradient({ type: "linear", coords: { x1: cx - dx * half, y1: cy - dy * half, x2: cx + dx * half, y2: cy + dy * half }, colorStops });
}

const toShadow = (s?: ShadowSpec) => (s ? new Shadow({ color: s.color, blur: s.blur, offsetX: s.offsetX, offsetY: s.offsetY }) : undefined);

function tag<T extends FabricObject>(obj: T, layer: PosterLayer, editable: boolean): T {
  (obj as MetaObject).__layer = { id: layer.id, type: layer.type, name: layer.name, role: layer.role, locked: layer.locked, props: structuredClone(layer.props) };
  const locked = !!layer.locked;
  obj.set({
    selectable: editable && !locked,
    evented: editable && !locked,
    hasControls: editable && !locked,
    lockMovementX: locked,
    lockMovementY: locked,
    objectCaching: true,
  });
  return obj;
}

/* ------------------------------------------------------------------ */
/* Object builders                                                     */
/* ------------------------------------------------------------------ */

async function loadImage(src: string) {
  return FabricImage.fromURL(src, { crossOrigin: "anonymous" });
}

function clipFor(kind: ImageProps["clip"], w: number, h: number, radius?: number): FabricObject | undefined {
  const c = { originX: "center" as const, originY: "center" as const, left: 0, top: 0 };
  switch (kind) {
    case "circle":
      return new Ellipse({ ...c, rx: w / 2, ry: h / 2 });
    case "rounded":
      return new Rect({ ...c, width: w, height: h, rx: radius ?? Math.min(w, h) * 0.06, ry: radius ?? Math.min(w, h) * 0.06 });
    case "arch": {
      const r = w / 2;
      const d = `M ${-w / 2} ${h / 2} L ${-w / 2} ${-h / 2 + r} A ${r} ${r} 0 0 1 ${w / 2} ${-h / 2 + r} L ${w / 2} ${h / 2} Z`;
      return new Path(d, { ...c });
    }
    case "hexagon": {
      const pts = Array.from({ length: 6 }, (_, i) => {
        const a = (Math.PI / 3) * i - Math.PI / 2;
        return { x: (Math.cos(a) * w) / 2, y: (Math.sin(a) * h) / 2 };
      });
      return new Polygon(pts, { ...c });
    }
    default:
      return undefined;
  }
}

function outlineFor(kind: ImageProps["clip"], w: number, h: number, radius: number | undefined, style: Record<string, unknown>): FabricObject {
  const c = { originX: "center" as const, originY: "center" as const, left: 0, top: 0, ...style };
  switch (kind) {
    case "circle":
      return new Ellipse({ ...c, rx: w / 2, ry: h / 2 });
    case "rounded":
      return new Rect({ ...c, width: w, height: h, rx: radius ?? Math.min(w, h) * 0.06, ry: radius ?? Math.min(w, h) * 0.06 });
    case "arch": {
      const r = w / 2;
      return new Path(`M ${-w / 2} ${h / 2} L ${-w / 2} ${-h / 2 + r} A ${r} ${r} 0 0 1 ${w / 2} ${-h / 2 + r} L ${w / 2} ${h / 2} Z`, c);
    }
    case "hexagon": {
      const pts = Array.from({ length: 6 }, (_, i) => {
        const a = (Math.PI / 3) * i - Math.PI / 2;
        return { x: (Math.cos(a) * w) / 2, y: (Math.sin(a) * h) / 2 };
      });
      return new Polygon(pts, c);
    }
    default:
      return new Rect({ ...c, width: w, height: h });
  }
}

/** Image layer → Group(backing?, image, border?) so borders and shadows follow clip shapes. */
export async function buildImage(layer: Extract<PosterLayer, { type: "image" }>, editable: boolean): Promise<FabricObject> {
  const p = layer.props;
  let img: FabricImage;
  try {
    img = await loadImage(p.src);
  } catch {
    const placeholder = new Rect({ ...ORIGIN, left: p.left, top: p.top, width: p.width, height: p.height, fill: "rgba(148,163,184,0.25)", stroke: "rgba(148,163,184,0.6)", strokeDashArray: [8, 6], angle: p.angle ?? 0 });
    return tag(placeholder, layer, editable);
  }
  const W0 = img.width || 1;
  const H0 = img.height || 1;
  let dispW: number;
  let dispH: number;
  let offsetX = 0;

  if (p.fit === "cover") {
    let crop = p.crop ?? null;
    if (!crop) {
      const s = Math.max(p.width / W0, p.height / H0);
      const cw = p.width / s;
      const ch = p.height / s;
      crop = { x: (W0 - cw) / 2, y: (H0 - ch) * 0.3, w: cw, h: ch }; // bias up: keeps faces in frame
    }
    img.set({ cropX: crop.x, cropY: crop.y, width: crop.w, height: crop.h, scaleX: p.width / crop.w, scaleY: p.height / crop.h });
    dispW = p.width;
    dispH = p.height;
  } else {
    // contain: never crop or distort (official logos)
    const s = Math.min(p.width / W0, p.height / H0);
    img.set({ scaleX: s, scaleY: s });
    dispW = W0 * s;
    dispH = H0 * s;
    offsetX = p.align === "left" ? 0 : p.align === "right" ? p.width - dispW : (p.width - dispW) / 2;
  }

  const localW = img.width!;
  const localH = img.height!;
  const clip = p.fit === "cover" ? clipFor(p.clip, localW, localH, p.radius ? p.radius / (img.scaleX || 1) : undefined) : undefined;
  img.set({ originX: "center", originY: "center", left: 0, top: 0, clipPath: clip });
  (img as MetaObject).__part = "image";

  const parts: FabricObject[] = [];
  if (p.shadow && p.fit === "cover") {
    const backing = outlineFor(p.clip, dispW, dispH, p.radius, { fill: "rgba(0,0,0,0.001)", shadow: toShadow(p.shadow) });
    (backing as MetaObject).__part = "backing";
    parts.push(backing);
  }
  parts.push(img);
  if (p.borderColor && p.borderWidth && p.fit === "cover") {
    const bw = p.borderWidth;
    const border = outlineFor(p.clip, dispW - bw, dispH - bw, p.radius, { fill: "", stroke: p.borderColor, strokeWidth: bw });
    (border as MetaObject).__part = "border";
    parts.push(border);
  }
  const group = new Group(parts, { ...ORIGIN, left: p.left + offsetX, top: p.top + (p.fit === "contain" ? (p.height - dispH) / 2 : 0), angle: p.angle ?? 0, opacity: p.opacity ?? 1, visible: p.visible ?? true, subTargetCheck: false, interactive: false });
  group.setControlsVisibility({ mt: false, mb: false, ml: false, mr: false }); // uniform scaling only — no distortion
  group.set({ lockSkewingX: true, lockSkewingY: true, lockScalingFlip: true });
  return tag(group, layer, editable);
}

export function buildShape(layer: Extract<PosterLayer, { type: "shape" }>, editable: boolean): FabricObject {
  const p: ShapeProps = layer.props;
  const common = {
    ...ORIGIN,
    left: p.left,
    top: p.top,
    angle: p.angle ?? 0,
    opacity: p.opacity ?? 1,
    visible: p.visible ?? true,
    stroke: p.stroke,
    strokeWidth: p.strokeWidth ?? 0,
    shadow: toShadow(p.shadow),
    fill: (toFabricFill(p.fill, p.width, p.height) ?? (p.shape === "ring" ? "" : "transparent")) as string,
  };
  let obj: FabricObject;
  switch (p.shape) {
    case "circle":
    case "ellipse":
      obj = new Ellipse({ ...common, rx: p.width / 2, ry: p.height / 2 });
      break;
    case "ring":
      obj = new Ellipse({ ...common, fill: "", rx: (p.width - (p.strokeWidth ?? 0)) / 2, ry: (p.height - (p.strokeWidth ?? 0)) / 2 });
      break;
    case "triangle":
      obj = new Triangle({ ...common, width: p.width, height: p.height });
      break;
    case "polygon": {
      const pts = p.points?.length ? p.points : [{ x: 0, y: 0 }, { x: p.width, y: 0 }, { x: p.width, y: p.height }];
      const minX = Math.min(...pts.map((q) => q.x));
      const minY = Math.min(...pts.map((q) => q.y));
      const maxX = Math.max(...pts.map((q) => q.x));
      const maxY = Math.max(...pts.map((q) => q.y));
      obj = new Polygon(pts, { ...common, left: p.left + minX, top: p.top + minY, fill: (toFabricFill(p.fill, maxX - minX, maxY - minY) ?? "") as string });
      break;
    }
    default:
      obj = new Rect({ ...common, width: p.width, height: p.height, rx: p.rx ?? 0, ry: p.rx ?? 0 });
  }
  return tag(obj, layer, editable);
}

export function buildText(layer: Extract<PosterLayer, { type: "text" }>, editable: boolean): FabricObject {
  const p: TextProps = layer.props;
  const text = new Textbox(p.uppercase ? p.text.toUpperCase() : p.text, {
    ...ORIGIN,
    left: p.left,
    top: p.top,
    width: p.width,
    angle: p.angle ?? 0,
    opacity: p.opacity ?? 1,
    visible: p.visible ?? true,
    fontFamily: p.fontFamily,
    fontSize: p.fontSize,
    fontWeight: p.fontWeight ?? 400,
    fontStyle: p.fontStyle ?? "normal",
    textAlign: p.textAlign ?? "left",
    lineHeight: p.lineHeight ?? 1.16,
    charSpacing: p.charSpacing ?? 0,
    shadow: toShadow(p.shadow),
    backgroundColor: p.backgroundColor,
    splitByGrapheme: false,
    editable,
  });
  // Text validation: shrink until real glyph metrics fit width and height budget.
  let size = p.fontSize;
  const maxH = p.maxHeight;
  for (let i = 0; i < 40; i++) {
    const tooWide = text.width! > p.width + 1;
    const tooTall = maxH ? text.height! > maxH : false;
    if ((!tooWide && !tooTall) || size <= 8) break;
    size = Math.max(8, size * 0.94);
    text.set({ fontSize: size, width: p.width });
    text.initDimensions();
  }
  text.set({ fill: (toFabricFill(p.fill, p.width, text.height ?? p.fontSize) ?? "#000") as string });
  return tag(text, layer, editable);
}

/** Background = gradient + optional artwork + legibility wash, all non-interactive. */
export async function buildBackground(layer: Extract<PosterLayer, { type: "background" }>, W: number, H: number): Promise<FabricObject[]> {
  const p = layer.props;
  const objects: FabricObject[] = [];
  const base = new Rect({ ...ORIGIN, left: 0, top: 0, width: W, height: H, fill: (toFabricFill(p.fill, W, H) ?? "#ffffff") as string, selectable: false, evented: false });
  objects.push(base);
  if (p.imageUrl) {
    try {
      const img = await loadImage(p.imageUrl);
      const s = Math.max(W / img.width!, H / img.height!);
      img.set({ ...ORIGIN, left: (W - img.width! * s) / 2, top: (H - img.height! * s) / 2, scaleX: s, scaleY: s, selectable: false, evented: false });
      objects.push(img);
    } catch {
      /* artwork unavailable: gradient remains */
    }
  }
  if (p.imageUrl && p.overlay) {
    objects.push(new Rect({ ...ORIGIN, left: 0, top: 0, width: W, height: H, fill: (toFabricFill(p.overlay, W, H) ?? "") as string, opacity: p.overlayOpacity ?? 1, selectable: false, evented: false }));
  }
  objects.forEach((o) => {
    (o as MetaObject).__layer = { id: layer.id, type: "background", name: layer.name, role: "background", locked: true, props: structuredClone(p) };
  });
  return objects;
}

export async function buildObjects(doc: PosterDocument, editable: boolean): Promise<FabricObject[]> {
  await loadFontsFor(doc.layers);
  const built = await Promise.all(
    doc.layers.map(async (layer): Promise<FabricObject[]> => {
      switch (layer.type) {
        case "background":
          return buildBackground(layer, doc.width, doc.height);
        case "image":
          return [await buildImage(layer, editable)];
        case "shape":
          return [buildShape(layer, editable)];
        case "text":
          return [buildText(layer, editable)];
      }
    }),
  );
  return built.flat();
}

/* ------------------------------------------------------------------ */
/* Static rendering / export                                           */
/* ------------------------------------------------------------------ */

export async function renderToCanvas(doc: PosterDocument) {
  const canvas = new StaticCanvas(undefined, { width: doc.width, height: doc.height, enableRetinaScaling: false, renderOnAddRemove: false });
  const objects = await buildObjects(doc, false);
  canvas.add(...objects);
  canvas.renderAll();
  return canvas;
}

export async function renderToDataURL(doc: PosterDocument, opts: { format?: "png" | "jpeg"; quality?: number; multiplier?: number } = {}) {
  const canvas = await renderToCanvas(doc);
  try {
    return canvas.toDataURL({ format: opts.format ?? "png", quality: opts.quality ?? 0.92, multiplier: opts.multiplier ?? 1 });
  } finally {
    canvas.dispose();
  }
}

export function dataUrlToBlob(dataUrl: string) {
  const [head, body] = dataUrl.split(",");
  const mime = /data:([^;]+)/.exec(head)?.[1] ?? "image/png";
  const bin = atob(body);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

/* ------------------------------------------------------------------ */
/* Editor → model                                                      */
/* ------------------------------------------------------------------ */

const round = (n: number) => Math.round(n * 100) / 100;

/** Serialize an interactive object back into its layer, baking scale into geometry. */
export function objectToLayer(obj: MetaObject): PosterLayer | null {
  const meta = obj.__layer;
  if (!meta || meta.type === "background") return null;
  const base = { id: meta.id, name: meta.name, role: meta.role, locked: meta.locked };
  const sx = obj.scaleX ?? 1;
  const sy = obj.scaleY ?? 1;
  const geometry = { left: round(obj.left ?? 0), top: round(obj.top ?? 0), angle: round(obj.angle ?? 0), opacity: obj.opacity ?? 1, visible: obj.visible ?? true };

  if (meta.type === "text") {
    const t = obj as unknown as Textbox;
    const prev = meta.props as TextProps;
    const scale = (sx + sy) / 2;
    return {
      ...base,
      type: "text",
      props: {
        ...prev,
        ...geometry,
        text: t.text ?? prev.text,
        width: round((t.width ?? prev.width) * sx),
        fontSize: round((t.fontSize ?? prev.fontSize) * scale),
        maxHeight: undefined,
        fontFamily: t.fontFamily ?? prev.fontFamily,
        fontWeight: (t.fontWeight as TextProps["fontWeight"]) ?? prev.fontWeight,
        fontStyle: (t.fontStyle as TextProps["fontStyle"]) ?? prev.fontStyle,
        textAlign: (t.textAlign as TextProps["textAlign"]) ?? prev.textAlign,
        lineHeight: t.lineHeight ?? prev.lineHeight,
        charSpacing: t.charSpacing ?? prev.charSpacing,
        uppercase: false, // text is stored exactly as displayed
      },
    };
  }

  if (meta.type === "image") {
    const prev = meta.props as ImageProps;
    if (!(obj instanceof Group)) return { ...base, type: "image", props: { ...prev, ...geometry } };
    const inner = obj.getObjects().find((o) => (o as MetaObject).__part === "image") as FabricImage | undefined;
    const w = obj.width! * sx;
    const h = obj.height! * sy;
    return {
      ...base,
      type: "image",
      props: {
        ...prev,
        ...geometry,
        width: round(w),
        height: round(h),
        align: "left",
        crop: inner && prev.fit === "cover" ? { x: inner.cropX ?? 0, y: inner.cropY ?? 0, w: inner.width!, h: inner.height! } : prev.crop ?? null,
        borderWidth: prev.borderWidth,
      },
    };
  }

  const prev = meta.props as ShapeProps;
  const w = round((obj.width ?? prev.width) * sx);
  const h = round((obj.height ?? prev.height) * sy);
  if (prev.shape === "polygon" && obj instanceof Polygon) {
    const minX = Math.min(...obj.points.map((p) => p.x));
    const minY = Math.min(...obj.points.map((p) => p.y));
    return { ...base, type: "shape", props: { ...prev, ...geometry, width: w, height: h, points: obj.points.map((p) => ({ x: round((p.x - minX) * sx), y: round((p.y - minY) * sy) })) } };
  }
  if (prev.shape === "ring") {
    return { ...base, type: "shape", props: { ...prev, ...geometry, width: w + (prev.strokeWidth ?? 0), height: h + (prev.strokeWidth ?? 0) } };
  }
  return { ...base, type: "shape", props: { ...prev, ...geometry, width: w, height: h } };
}
