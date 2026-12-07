"use client";

import type { Canvas } from "fabric";
import {
  AlignCenter, AlignLeft, AlignRight, ArrowDown, ArrowLeft, ArrowUp, Circle, Copy, Crop, Download, Eye, EyeOff, Heart, ImageIcon, ImagePlus,
  Layers as LayersIcon, Lock, Maximize, Redo2, Save, Sparkles, Square, Trash2, Type, Undo2, Unlock, ZoomIn, ZoomOut,
} from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ErrorState, Notice, Skeleton } from "@/components/ui/feedback";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { api, uploadAsset } from "@/lib/api/client";
import { EDITOR_FONTS } from "@/modules/poster-engine/catalog";
import type { LayerMeta, MetaObject } from "@/modules/poster-engine/render/fabric-renderer";
import type { BackgroundProps, Fill, GradientSpec, ImageProps, PosterLayer, ShapeProps, TextProps } from "@/types/poster";
import { cn } from "@/utils/cn";

type Renderer = typeof import("@/modules/poster-engine/render/fabric-renderer");
type FabricModule = typeof import("fabric");

type DesignResponse = {
  design: { id: string; name: string; width: number; height: number; version: number; project_id: string; organization_id: string; artwork_source: string; project: { title: string; status: string } };
  layers: PosterLayer[];
  favorite: boolean;
  permissions: { canEdit: boolean; canUnlockBranding: boolean };
};

const BRANDING_ROLES = new Set(["official_logo", "school_logo", "department_logo", "organization_name", "qr_code"]);
const HISTORY_LIMIT = 60;

const layerIcon = (type: string) => (type === "text" ? Type : type === "image" ? ImageIcon : type === "background" ? LayersIcon : Square);
const isGradient = (f: Fill | undefined): f is GradientSpec => typeof f === "object" && f !== null;
const solidOf = (f: Fill | undefined, fallback = "#000000") => (typeof f === "string" && /^#[0-9a-f]{6}$/i.test(f) ? f : isGradient(f) ? f.colors[0]?.slice(0, 7) ?? fallback : fallback);

export function PosterEditor({ designId }: { designId: string }) {
  const canvasEl = React.useRef<HTMLCanvasElement>(null);
  const stageRef = React.useRef<HTMLDivElement>(null);
  const canvasRef = React.useRef<Canvas | null>(null);
  const modsRef = React.useRef<{ fabric: FabricModule; renderer: Renderer } | null>(null);
  const bgRef = React.useRef<Extract<PosterLayer, { type: "background" }> | null>(null);
  const [bg, setBgState] = React.useState<Extract<PosterLayer, { type: "background" }> | null>(null);
  const historyRef = React.useRef<{ stack: PosterLayer[][]; index: number }>({ stack: [], index: -1 });
  const restoringRef = React.useRef(false);

  const [data, setData] = React.useState<DesignResponse | null>(null);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [ready, setReady] = React.useState(false);
  const [zoom, setZoom] = React.useState(0.5);
  const [layers, setLayers] = React.useState<(LayerMeta & { hidden: boolean })[]>([]);
  const [selected, setSelected] = React.useState<MetaObject | null>(null);
  const [, force] = React.useReducer((x: number) => x + 1, 0);
  const [dirty, setDirty] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [version, setVersion] = React.useState<number>(0);
  const [favorite, setFavorite] = React.useState(false);
  const [exportOpen, setExportOpen] = React.useState(false);
  const [cropOpen, setCropOpen] = React.useState(false);
  const [panel, setPanel] = React.useState<"layers" | "properties">("properties");
  const [canUndo, setCanUndo] = React.useState(false);
  const [canRedo, setCanRedo] = React.useState(false);

  const W = data?.design.width ?? 1080;
  const H = data?.design.height ?? 1350;
  const canEdit = data?.permissions.canEdit ?? false;

  /* ------------------------------------------------------------------ */
  /* Serialization & history                                             */
  /* ------------------------------------------------------------------ */

  const serialize = React.useCallback((): PosterLayer[] => {
    const canvas = canvasRef.current;
    const r = modsRef.current?.renderer;
    if (!canvas || !r) return [];
    const out: PosterLayer[] = [];
    if (bgRef.current) out.push(structuredClone(bgRef.current));
    for (const obj of canvas.getObjects() as MetaObject[]) {
      const l = r.objectToLayer(obj);
      if (l) out.push(l);
    }
    return out;
  }, []);

  const refreshLayers = React.useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setLayers((canvas.getObjects() as MetaObject[]).filter((o) => o.__layer && o.__layer.type !== "background").map((o) => ({ ...o.__layer!, hidden: o.visible === false })));
  }, []);

  const updateHistoryFlags = () => {
    const h = historyRef.current;
    setCanUndo(h.index > 0);
    setCanRedo(h.index < h.stack.length - 1);
  };

  const pushHistory = React.useCallback(() => {
    if (restoringRef.current) return;
    const snap = serialize();
    const h = historyRef.current;
    h.stack = h.stack.slice(0, h.index + 1);
    h.stack.push(snap);
    if (h.stack.length > HISTORY_LIMIT) h.stack.shift();
    h.index = h.stack.length - 1;
    updateHistoryFlags();
    setDirty(true);
    refreshLayers();
  }, [serialize, refreshLayers]);

  const load = React.useCallback(async (docLayers: PosterLayer[]) => {
    const canvas = canvasRef.current;
    const mods = modsRef.current;
    if (!canvas || !mods) return;
    restoringRef.current = true;
    canvas.discardActiveObject();
    canvas.clear();
    bgRef.current = (docLayers.find((l) => l.type === "background") as typeof bgRef.current) ?? null;
    setBgState(bgRef.current);
    const objects = await mods.renderer.buildObjects({ width: W, height: H, layers: docLayers }, canEdit);
    canvas.add(...objects);
    canvas.requestRenderAll();
    restoringRef.current = false;
    setSelected(null);
    refreshLayers();
  }, [W, H, canEdit, refreshLayers]);

  const undo = async () => {
    const h = historyRef.current;
    if (h.index <= 0) return;
    h.index -= 1;
    await load(h.stack[h.index]);
    updateHistoryFlags();
    setDirty(true);
  };
  const redo = async () => {
    const h = historyRef.current;
    if (h.index >= h.stack.length - 1) return;
    h.index += 1;
    await load(h.stack[h.index]);
    updateHistoryFlags();
    setDirty(true);
  };

  /* ------------------------------------------------------------------ */
  /* Zoom                                                                */
  /* ------------------------------------------------------------------ */

  const applyZoom = React.useCallback((z: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const clamped = Math.min(3, Math.max(0.1, z));
    canvas.setZoom(clamped);
    canvas.setDimensions({ width: W * clamped, height: H * clamped });
    setZoom(clamped);
  }, [W, H]);

  const fitToScreen = React.useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const z = Math.min((stage.clientWidth - 48) / W, (stage.clientHeight - 48) / H);
    applyZoom(Math.max(0.1, z));
  }, [W, H, applyZoom]);

  React.useEffect(() => {
    if (!ready) return;
    const onResize = () => fitToScreen();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [ready, fitToScreen]);

  /* ------------------------------------------------------------------ */
  /* Init                                                                */
  /* ------------------------------------------------------------------ */

  React.useEffect(() => {
    let cancelled = false;
    api<DesignResponse>(`/api/designs/${designId}`)
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setVersion(d.design.version);
        setFavorite(d.favorite);
      })
      .catch((e: Error) => !cancelled && setLoadError(e.message));
    return () => {
      cancelled = true;
    };
  }, [designId]);

  React.useEffect(() => {
    if (!data || !canvasEl.current) return;
    let disposed = false;
    (async () => {
      const [fabric, renderer] = await Promise.all([import("fabric"), import("@/modules/poster-engine/render/fabric-renderer")]);
      if (disposed || !canvasEl.current) return;
      modsRef.current = { fabric, renderer };
      const canvas = new fabric.Canvas(canvasEl.current, {
        width: data.design.width,
        height: data.design.height,
        preserveObjectStacking: true,
        uniformScaling: true,
        selectionColor: "rgba(59,108,246,0.08)",
        selectionBorderColor: "#3b6cf6",
        enableRetinaScaling: true,
      });
      fabric.InteractiveFabricObject.ownDefaults = {
        ...fabric.InteractiveFabricObject.ownDefaults,
        cornerColor: "#ffffff",
        cornerStrokeColor: "#3b6cf6",
        borderColor: "#3b6cf6",
        cornerStyle: "circle",
        transparentCorners: false,
        cornerSize: 12,
        padding: 4,
      };
      canvasRef.current = canvas;
      const onSelect = () => {
        const active = canvas.getActiveObject() as MetaObject | undefined;
        setSelected(active && active.__layer ? active : null);
        if (active) setPanel("properties");
      };
      canvas.on("selection:created", onSelect);
      canvas.on("selection:updated", onSelect);
      canvas.on("selection:cleared", () => setSelected(null));
      canvas.on("object:modified", () => {
        pushHistory();
        force();
      });
      canvas.on("text:editing:exited", () => pushHistory());

      await load(data.layers);
      historyRef.current = { stack: [serialize()], index: 0 };
      updateHistoryFlags();
      setDirty(false);
      setReady(true);
      fitToScreen();
    })();
    return () => {
      disposed = true;
      canvasRef.current?.dispose();
      canvasRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  /* ------------------------------------------------------------------ */
  /* Mutations                                                           */
  /* ------------------------------------------------------------------ */

  const bgCount = () => (canvasRef.current?.getObjects() as MetaObject[]).filter((o) => o.__layer?.type === "background").length;

  const replaceObject = async (old: MetaObject, layer: PosterLayer) => {
    const canvas = canvasRef.current;
    const mods = modsRef.current;
    if (!canvas || !mods) return;
    const index = canvas.getObjects().indexOf(old);
    const [obj] = await mods.renderer.buildObjects({ width: W, height: H, layers: [layer] }, canEdit);
    canvas.remove(old);
    canvas.insertAt(index, obj);
    canvas.setActiveObject(obj);
    setSelected(obj as MetaObject);
    canvas.requestRenderAll();
    pushHistory();
  };

  const updateMetaProps = (obj: MetaObject, patch: Record<string, unknown>) => {
    if (obj.__layer) obj.__layer.props = { ...obj.__layer.props, ...patch } as LayerMeta["props"];
  };

  const setProp = (patch: Record<string, unknown>, meta?: Record<string, unknown>) => {
    const obj = selected;
    const canvas = canvasRef.current;
    if (!obj || !canvas) return;
    obj.set(patch);
    if ("fontSize" in patch || "width" in patch || "lineHeight" in patch || "charSpacing" in patch || "fontFamily" in patch || "fontWeight" in patch) (obj as unknown as { initDimensions?: () => void }).initDimensions?.();
    obj.setCoords();
    if (meta) updateMetaProps(obj, meta);
    canvas.requestRenderAll();
    pushHistory();
    force();
  };

  const setFill = (fill: Fill) => {
    const obj = selected;
    const r = modsRef.current?.renderer;
    if (!obj || !r) return;
    const fabricFill = r.toFabricFill(fill, obj.width ?? 100, obj.height ?? 100);
    const isRing = (obj.__layer?.props as ShapeProps | undefined)?.shape === "ring";
    setProp(isRing ? { stroke: typeof fill === "string" ? fill : fill.colors[0] } : { fill: fabricFill }, isRing ? { stroke: typeof fill === "string" ? fill : fill.colors[0] } : { fill });
  };

  const addLayer = async (layer: PosterLayer) => {
    const canvas = canvasRef.current;
    const mods = modsRef.current;
    if (!canvas || !mods) return;
    const [obj] = await mods.renderer.buildObjects({ width: W, height: H, layers: [layer] }, true);
    canvas.add(obj);
    canvas.setActiveObject(obj);
    setSelected(obj as MetaObject);
    canvas.requestRenderAll();
    pushHistory();
  };

  const newId = () => `new-${Date.now()}-${Math.floor(Math.random() * 1e4)}`;
  const addText = () => addLayer({ id: newId(), type: "text", name: "Text", props: { text: "Double-click to edit", left: W * 0.1, top: H * 0.4, width: W * 0.8, fontFamily: "Montserrat", fontSize: Math.round(Math.min(W, H) * 0.05), fontWeight: 700, fill: "#ffffff", textAlign: "center", lineHeight: 1.15 } });
  const addShape = (shape: "rect" | "circle") => addLayer({ id: newId(), type: "shape", name: shape === "rect" ? "Rectangle" : "Circle", role: "decoration", props: { shape, left: W * 0.35, top: H * 0.4, width: Math.min(W, H) * 0.3, height: Math.min(W, H) * 0.3, fill: "#3b6cf6", rx: shape === "rect" ? 12 : undefined, opacity: 0.9 } });

  const pickFile = (accept = "image/png,image/jpeg,image/webp") =>
    new Promise<File | null>((resolve) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = accept;
      input.onchange = () => resolve(input.files?.[0] ?? null);
      input.click();
    });

  const addImage = async () => {
    if (!data) return;
    const file = await pickFile();
    if (!file) return;
    const t = toast.loading("Uploading image…");
    try {
      const asset = await uploadAsset(file, data.design.organization_id, "supporting", data.design.project_id);
      const ratio = asset.width && asset.height ? asset.height / asset.width : 1;
      const w = Math.min(W, H) * 0.4;
      await addLayer({ id: newId(), type: "image", name: "Image", role: "supporting_photo", props: { src: asset.public_url, left: W * 0.3, top: H * 0.3, width: w, height: w * ratio, fit: "cover", clip: "rounded" } });
      toast.success("Image added", { id: t });
    } catch (e) {
      toast.error((e as Error).message, { id: t });
    }
  };

  const replaceImage = async () => {
    const obj = selected;
    const r = modsRef.current?.renderer;
    if (!obj || !r || !data) return;
    const file = await pickFile(obj.__layer?.role === "official_logo" ? "image/png,image/jpeg,image/webp,image/svg+xml" : undefined);
    if (!file) return;
    const t = toast.loading("Replacing image…");
    try {
      const asset = await uploadAsset(file, data.design.organization_id, obj.__layer?.role?.includes("logo") ? "logo" : "supporting", data.design.project_id);
      const layer = r.objectToLayer(obj);
      if (layer?.type !== "image") return;
      await replaceObject(obj, { ...layer, props: { ...layer.props, src: asset.public_url, crop: null } });
      toast.success("Image replaced", { id: t });
    } catch (e) {
      toast.error((e as Error).message, { id: t });
    }
  };

  const remove = () => {
    const canvas = canvasRef.current;
    if (!canvas || !selected || selected.__layer?.locked) return;
    canvas.remove(selected);
    canvas.discardActiveObject();
    setSelected(null);
    canvas.requestRenderAll();
    pushHistory();
  };

  const duplicate = async () => {
    const r = modsRef.current?.renderer;
    if (!selected || !r) return;
    const layer = r.objectToLayer(selected);
    if (!layer) return;
    const copy = structuredClone(layer) as PosterLayer;
    copy.id = newId();
    copy.name = `${layer.name} copy`;
    copy.locked = false;
    if (copy.type !== "background") {
      copy.props.left += 24;
      copy.props.top += 24;
    }
    if (copy.role && BRANDING_ROLES.has(copy.role)) copy.role = "decoration";
    await addLayer(copy);
  };

  const move = (dir: "up" | "down") => {
    const canvas = canvasRef.current;
    if (!canvas || !selected) return;
    if (dir === "up") canvas.bringObjectForward(selected);
    else {
      const idx = canvas.getObjects().indexOf(selected);
      if (idx > bgCount()) canvas.sendObjectBackwards(selected);
    }
    canvas.requestRenderAll();
    pushHistory();
  };

  const objectFor = (id: string) => (canvasRef.current?.getObjects() as MetaObject[] | undefined)?.find((o) => o.__layer?.id === id);

  const toggleLock = (id: string) => {
    const obj = objectFor(id);
    const canvas = canvasRef.current;
    if (!obj?.__layer || !canvas) return;
    if (obj.__layer.locked && obj.__layer.role && BRANDING_ROLES.has(obj.__layer.role) && !data?.permissions.canUnlockBranding) {
      toast.error("Official branding is locked by your institution's administrator.");
      return;
    }
    const locked = !obj.__layer.locked;
    obj.__layer.locked = locked;
    obj.set({ selectable: !locked, evented: !locked, hasControls: !locked, lockMovementX: locked, lockMovementY: locked });
    if (locked) canvas.discardActiveObject();
    canvas.requestRenderAll();
    pushHistory();
  };

  const toggleVisible = (id: string) => {
    const obj = objectFor(id);
    if (!obj) return;
    obj.set({ visible: !obj.visible });
    canvasRef.current?.requestRenderAll();
    pushHistory();
  };

  const selectLayer = (id: string) => {
    const obj = objectFor(id);
    const canvas = canvasRef.current;
    if (!obj || !canvas || obj.__layer?.locked) return;
    canvas.setActiveObject(obj);
    canvas.requestRenderAll();
    setSelected(obj);
  };

  /* ------------------------------------------------------------------ */
  /* Background                                                          */
  /* ------------------------------------------------------------------ */

  const setBackground = async (patch: Partial<BackgroundProps>) => {
    const canvas = canvasRef.current;
    const mods = modsRef.current;
    if (!canvas || !mods || !bgRef.current) return;
    bgRef.current = { ...bgRef.current, props: { ...bgRef.current.props, ...patch } };
    setBgState(bgRef.current);
    const old = (canvas.getObjects() as MetaObject[]).filter((o) => o.__layer?.type === "background");
    old.forEach((o) => canvas.remove(o));
    const objs = await mods.renderer.buildBackground(bgRef.current, W, H);
    canvas.insertAt(0, ...objs);
    canvas.requestRenderAll();
    pushHistory();
    force();
  };

  const [artLoading, setArtLoading] = React.useState(false);
  const regenerateArtwork = async () => {
    setArtLoading(true);
    try {
      const { url } = await api<{ url: string }>("/api/ai/generate-artwork", { method: "POST", json: { designId } });
      const current = bgRef.current;
      await setBackground({ imageUrl: url, overlay: current?.props.overlay ?? { type: "linear", angle: 90, colors: ["rgba(0,0,0,0.45)", "rgba(0,0,0,0.25)", "rgba(0,0,0,0.6)"] } });
      toast.success("New AI background applied");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setArtLoading(false);
    }
  };

  const uploadBackground = async () => {
    if (!data) return;
    const file = await pickFile();
    if (!file) return;
    const t = toast.loading("Uploading background…");
    try {
      const asset = await uploadAsset(file, data.design.organization_id, "background", data.design.project_id);
      await setBackground({ imageUrl: asset.public_url, overlay: bgRef.current?.props.overlay ?? { type: "linear", angle: 90, colors: ["rgba(0,0,0,0.35)", "rgba(0,0,0,0.2)", "rgba(0,0,0,0.55)"] } });
      toast.success("Background replaced", { id: t });
    } catch (e) {
      toast.error((e as Error).message, { id: t });
    }
  };

  /* ------------------------------------------------------------------ */
  /* Save / export / favourite                                           */
  /* ------------------------------------------------------------------ */

  const save = React.useCallback(async () => {
    if (!canEdit) return;
    setSaving(true);
    try {
      const res = await api<{ version: number; layers: PosterLayer[] }>(`/api/designs/${designId}`, { method: "PUT", json: { layers: serialize(), expectedVersion: version } });
      setVersion(res.version);
      setDirty(false);
      // rebind DB-assigned layer ids so the next save keeps branding identity
      await load(res.layers);
      historyRef.current = { stack: [serialize()], index: 0 };
      updateHistoryFlags();
      toast.success("Design saved");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }, [canEdit, designId, serialize, version, load]);

  React.useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing = ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || (selected as unknown as { isEditing?: boolean })?.isEditing;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        save();
        return;
      }
      if (typing) return;
      if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); redo(); }
      else if (mod && e.key.toLowerCase() === "d") { e.preventDefault(); duplicate(); }
      else if ((e.key === "Delete" || e.key === "Backspace") && selected) { e.preventDefault(); remove(); }
      else if (selected && e.key.startsWith("Arrow")) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        selected.set({ left: (selected.left ?? 0) + dx, top: (selected.top ?? 0) + dy });
        selected.setCoords();
        canvasRef.current?.requestRenderAll();
        pushHistory();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const toggleFavorite = async () => {
    try {
      const res = await api<{ favorite: boolean }>(`/api/designs/${designId}/favorite`, { method: "POST" });
      setFavorite(res.favorite);
      toast.success(res.favorite ? "Added to favourites" : "Removed from favourites");
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  /* ------------------------------------------------------------------ */
  /* Render                                                              */
  /* ------------------------------------------------------------------ */

  if (loadError) return <div className="p-8"><ErrorState message={loadError} onRetry={() => location.reload()} /></div>;

  const meta = selected?.__layer;
  const props = meta?.props as (TextProps & ShapeProps & ImageProps) | undefined;

  return (
    <div className="flex h-dvh flex-col bg-[#eef0f6] lg:h-dvh">
      {/* toolbar */}
      <header className="z-20 flex flex-wrap items-center gap-2 border-b border-border bg-surface px-3 py-2 shadow-sm">
        <Link href={data ? `/gallery/${data.design.project_id}` : "/gallery"} className="rounded-lg p-2 text-muted hover:bg-royal-100/60" aria-label="Back to project"><ArrowLeft className="h-4 w-4" /></Link>
        <div className="mr-2 min-w-0">
          <p className="truncate text-sm font-semibold">{data?.design.project.title ?? "Loading…"}</p>
          <p className="truncate text-[11px] text-subtle">{data?.design.name} · v{version} · {saving ? "Saving…" : dirty ? "Unsaved changes" : "All changes saved"}</p>
        </div>
        <div className="flex items-center gap-1 border-l border-border pl-2">
          <ToolButton label="Undo (Ctrl+Z)" onClick={undo} disabled={!canUndo}><Undo2 /></ToolButton>
          <ToolButton label="Redo (Ctrl+Y)" onClick={redo} disabled={!canRedo}><Redo2 /></ToolButton>
        </div>
        {canEdit && (
          <div className="flex items-center gap-1 border-l border-border pl-2">
            <ToolButton label="Add text" onClick={addText}><Type /></ToolButton>
            <ToolButton label="Add rectangle" onClick={() => addShape("rect")}><Square /></ToolButton>
            <ToolButton label="Add circle" onClick={() => addShape("circle")}><Circle /></ToolButton>
            <ToolButton label="Add image" onClick={addImage}><ImagePlus /></ToolButton>
          </div>
        )}
        <div className="flex items-center gap-1 border-l border-border pl-2">
          <ToolButton label="Zoom out" onClick={() => applyZoom(zoom - 0.1)}><ZoomOut /></ToolButton>
          <span className="w-12 text-center text-xs font-semibold tabular-nums">{Math.round(zoom * 100)}%</span>
          <ToolButton label="Zoom in" onClick={() => applyZoom(zoom + 0.1)}><ZoomIn /></ToolButton>
          <ToolButton label="Fit to screen" onClick={fitToScreen}><Maximize /></ToolButton>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <ToolButton label={favorite ? "Remove from favourites" : "Add to favourites"} onClick={toggleFavorite}><Heart className={cn(favorite && "fill-rose-500 text-rose-500")} /></ToolButton>
          <Button variant="secondary" size="sm" onClick={() => setExportOpen(true)} disabled={!ready}><Download /> Export</Button>
          {canEdit && <Button size="sm" onClick={save} loading={saving} disabled={!dirty || !ready}><Save /> Save</Button>}
        </div>
      </header>

      {!canEdit && data && <Notice tone="info" className="m-3 mb-0">You can view and export this design. Editing is limited to its creator, reviewers and (after approval) the design team.</Notice>}

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* layers */}
        <aside className={cn("order-3 max-h-72 w-full shrink-0 overflow-y-auto border-t border-border bg-surface lg:order-1 lg:max-h-none lg:w-64 lg:border-r lg:border-t-0", panel !== "layers" && "hidden lg:block")}>
          <div className="sticky top-0 flex items-center justify-between border-b border-border bg-surface px-4 py-3">
            <p className="text-xs font-bold uppercase tracking-wider text-subtle">Layers</p>
            <span className="text-xs text-subtle">{layers.length}</span>
          </div>
          <ul className="p-2">
            {[...layers].reverse().map((l) => {
              const Icon = layerIcon(l.type);
              const active = meta?.id === l.id;
              return (
                <li key={l.id}>
                  <div className={cn("group flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm", active ? "bg-royal-100 text-royal-700" : "hover:bg-background")}>
                    <button className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={() => selectLayer(l.id)} disabled={l.locked}>
                      <Icon className="h-3.5 w-3.5 shrink-0 text-subtle" />
                      <span className={cn("truncate", l.hidden && "opacity-40")}>{l.name}</span>
                    </button>
                    {canEdit && (
                      <>
                        <button onClick={() => toggleVisible(l.id)} className="rounded p-1 text-subtle opacity-60 hover:bg-white hover:opacity-100" aria-label={l.hidden ? `Show ${l.name}` : `Hide ${l.name}`}>{l.hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}</button>
                        <button onClick={() => toggleLock(l.id)} className={cn("rounded p-1 hover:bg-white", l.locked ? "text-amber-600" : "text-subtle opacity-60 hover:opacity-100")} aria-label={l.locked ? `Unlock ${l.name}` : `Lock ${l.name}`}>{l.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}</button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </aside>

        {/* stage */}
        <div ref={stageRef} className="checkerboard relative order-1 min-h-[50vh] flex-1 overflow-auto lg:order-2">
          {!ready && <div className="absolute inset-0 grid place-items-center"><Skeleton className="h-[70%] w-[45%]" /></div>}
          <div className="flex min-h-full min-w-full items-center justify-center p-6">
            <div className="shadow-[0_30px_80px_-20px_rgba(11,18,48,0.45)]">
              <canvas ref={canvasEl} />
            </div>
          </div>
        </div>

        {/* properties */}
        <aside className={cn("order-2 max-h-[45vh] w-full shrink-0 overflow-y-auto border-t border-border bg-surface lg:order-3 lg:max-h-none lg:w-80 lg:border-l lg:border-t-0", panel !== "properties" && "hidden lg:block")}>
          {canEdit && meta && props ? (
            <div className="space-y-5 p-4">
              <div className="flex items-center justify-between">
                <p className="truncate text-sm font-bold">{meta.name}</p>
                <div className="flex gap-1">
                  <ToolButton label="Bring forward" onClick={() => move("up")}><ArrowUp /></ToolButton>
                  <ToolButton label="Send backward" onClick={() => move("down")}><ArrowDown /></ToolButton>
                  <ToolButton label="Duplicate (Ctrl+D)" onClick={duplicate}><Copy /></ToolButton>
                  <ToolButton label="Delete" onClick={remove}><Trash2 /></ToolButton>
                </div>
              </div>

              <Section title="Position & size">
                <div className="grid grid-cols-2 gap-2">
                  <NumberField label="X" value={selected!.left ?? 0} onChange={(v) => setProp({ left: v })} />
                  <NumberField label="Y" value={selected!.top ?? 0} onChange={(v) => setProp({ top: v })} />
                  <NumberField label="Width" value={(selected!.width ?? 0) * (selected!.scaleX ?? 1)} onChange={(v) => meta.type === "text" ? setProp({ width: v / (selected!.scaleX ?? 1) }) : setProp({ scaleX: v / (selected!.width || 1), ...(meta.type === "image" ? { scaleY: v / (selected!.width || 1) } : {}) })} />
                  <NumberField label="Rotation" value={selected!.angle ?? 0} onChange={(v) => setProp({ angle: v })} />
                </div>
                <RangeField label="Opacity" value={Math.round((selected!.opacity ?? 1) * 100)} min={0} max={100} onChange={(v) => setProp({ opacity: v / 100 })} />
              </Section>

              {meta.type === "text" && (
                <Section title="Text">
                  <Textarea aria-label="Text content" value={(selected as unknown as { text: string }).text} onChange={(e) => setProp({ text: e.target.value })} className="min-h-20" />
                  <Field label="Font" htmlFor="font">
                    <Select id="font" value={(selected as unknown as { fontFamily: string }).fontFamily} onChange={async (e) => { await document.fonts.load(`700 40px "${e.target.value}"`).catch(() => undefined); setProp({ fontFamily: e.target.value }); }}>
                      {EDITOR_FONTS.map((f) => <option key={f} value={f}>{f}</option>)}
                    </Select>
                  </Field>
                  <div className="grid grid-cols-2 gap-2">
                    <NumberField label="Size" value={(selected as unknown as { fontSize: number }).fontSize * (selected!.scaleX ?? 1)} onChange={(v) => setProp({ fontSize: v / (selected!.scaleX ?? 1) })} />
                    <Field label="Weight" htmlFor="weight">
                      <Select id="weight" value={String((selected as unknown as { fontWeight: string | number }).fontWeight)} onChange={(e) => setProp({ fontWeight: Number(e.target.value) || e.target.value })}>
                        {[300, 400, 500, 600, 700, 800].map((w) => <option key={w} value={w}>{w}</option>)}
                      </Select>
                    </Field>
                  </div>
                  <RangeField label="Letter spacing" value={(selected as unknown as { charSpacing: number }).charSpacing ?? 0} min={-100} max={800} onChange={(v) => setProp({ charSpacing: v })} />
                  <RangeField label="Line spacing" value={Math.round(((selected as unknown as { lineHeight: number }).lineHeight ?? 1.16) * 100)} min={70} max={250} onChange={(v) => setProp({ lineHeight: v / 100 })} />
                  <div className="flex gap-1">
                    {(["left", "center", "right"] as const).map((a) => {
                      const Icon = a === "left" ? AlignLeft : a === "center" ? AlignCenter : AlignRight;
                      const on = (selected as unknown as { textAlign: string }).textAlign === a;
                      return <button key={a} onClick={() => setProp({ textAlign: a })} aria-pressed={on} aria-label={`Align ${a}`} className={cn("flex-1 rounded-lg border py-1.5", on ? "border-royal-500 bg-royal-100 text-royal-700" : "border-border")}><Icon className="mx-auto h-4 w-4" /></button>;
                    })}
                    <button onClick={() => setProp({ fontStyle: (selected as unknown as { fontStyle: string }).fontStyle === "italic" ? "normal" : "italic" })} className="flex-1 rounded-lg border border-border py-1.5 text-sm italic" aria-label="Toggle italic">I</button>
                  </div>
                </Section>
              )}

              {(meta.type === "text" || meta.type === "shape") && (
                <Section title="Colour">
                  <FillEditor fill={(props.shape === "ring" ? props.stroke : props.fill) as Fill} onChange={setFill} allowGradient={props.shape !== "ring"} />
                </Section>
              )}

              {meta.type === "image" && (
                <Section title="Image">
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="secondary" size="sm" onClick={replaceImage}><ImagePlus /> Replace</Button>
                    {props.fit === "cover" && <Button variant="secondary" size="sm" onClick={() => setCropOpen(true)}><Crop /> Crop</Button>}
                  </div>
                  {props.fit === "contain" && <p className="text-xs text-subtle">Logos keep their original proportions and are never cropped.</p>}
                  {props.fit === "cover" && (
                    <Field label="Frame shape" htmlFor="clip">
                      <Select id="clip" value={props.clip ?? "rect"} onChange={(e) => { const l = modsRef.current!.renderer.objectToLayer(selected!); if (l?.type === "image") replaceObject(selected!, { ...l, props: { ...l.props, clip: e.target.value as ImageProps["clip"] } }); }}>
                        {["rect", "rounded", "circle", "arch", "hexagon"].map((c) => <option key={c} value={c}>{c}</option>)}
                      </Select>
                    </Field>
                  )}
                </Section>
              )}
            </div>
          ) : (
            <div className="space-y-5 p-4">
              <p className="text-sm font-bold">Background</p>
              {bg && canEdit ? (
                <>
                  <Section title="Gradient">
                    <FillEditor fill={bg.props.fill} onChange={(fill) => setBackground({ fill })} allowGradient />
                  </Section>
                  <Section title="Artwork">
                    {bg.props.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={bg.props.imageUrl} alt="Current background artwork" className="aspect-video w-full rounded-lg object-cover" />
                    ) : (
                      <p className="text-xs text-subtle">No artwork image — the gradient and procedural elements form the background.</p>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      <Button variant="secondary" size="sm" onClick={uploadBackground}><ImagePlus /> Upload</Button>
                      <Button variant="secondary" size="sm" onClick={regenerateArtwork} loading={artLoading}><Sparkles /> AI artwork</Button>
                    </div>
                    {bg.props.imageUrl && (
                      <>
                        <RangeField label="Legibility wash" value={Math.round((bg.props.overlayOpacity ?? 1) * 100)} min={0} max={100} onChange={(v) => setBackground({ overlayOpacity: v / 100 })} />
                        <Button variant="ghost" size="sm" onClick={() => setBackground({ imageUrl: null })}><Trash2 /> Remove artwork</Button>
                      </>
                    )}
                  </Section>
                </>
              ) : (
                <p className="text-sm text-muted">Select an element on the canvas to edit it.</p>
              )}
              <p className="text-xs text-subtle">Tip: double-click text to edit in place. Arrow keys nudge (Shift = 10px). Ctrl+S saves.</p>
            </div>
          )}
        </aside>
      </div>

      {/* mobile panel switcher */}
      <div className="flex border-t border-border bg-surface lg:hidden">
        {(["properties", "layers"] as const).map((p) => (
          <button key={p} onClick={() => setPanel(p)} className={cn("flex-1 py-2.5 text-sm font-semibold capitalize", panel === p ? "text-royal-600" : "text-muted")}>{p}</button>
        ))}
      </div>

      {data && <ExportDialog open={exportOpen} onClose={() => setExportOpen(false)} designId={designId} name={data.design.project.title} width={W} height={H} getLayers={serialize} />}
      {cropOpen && selected && ready && (
        <CropDialog
          obj={selected}
          onClose={() => setCropOpen(false)}
          onApply={(crop) => {
            const l = modsRef.current!.renderer.objectToLayer(selected);
            if (l?.type === "image") replaceObject(selected, { ...l, props: { ...l.props, crop } });
            setCropOpen(false);
          }}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Small editor controls                                               */
/* ------------------------------------------------------------------ */

function ToolButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button onClick={onClick} disabled={disabled} title={label} aria-label={label} className="grid h-8 w-8 place-items-center rounded-lg text-muted transition hover:bg-royal-100/70 hover:text-foreground disabled:opacity-35 [&_svg]:h-4 [&_svg]:w-4">
      {children}
    </button>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 border-t border-border pt-4 first:border-0 first:pt-0">
      <p className="text-[11px] font-bold uppercase tracking-wider text-subtle">{title}</p>
      {children}
    </section>
  );
}

function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const id = React.useId();
  const rounded = String(Math.round(value));
  const [local, setLocal] = React.useState(rounded);
  const [prev, setPrev] = React.useState(rounded);
  if (prev !== rounded) {
    setPrev(rounded);
    setLocal(rounded);
  }
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-[11px] font-semibold text-subtle">{label}</label>
      <Input id={id} type="number" className="h-8 text-xs" value={local} onChange={(e) => setLocal(e.target.value)} onBlur={() => { const n = Number(local); if (Number.isFinite(n)) onChange(n); }} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
    </div>
  );
}

function RangeField({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  const id = React.useId();
  return (
    <div>
      <div className="mb-1 flex justify-between text-[11px] font-semibold text-subtle"><label htmlFor={id}>{label}</label><span className="tabular-nums">{value}</span></div>
      <input id={id} type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-royal-600" />
    </div>
  );
}

function FillEditor({ fill, onChange, allowGradient }: { fill: Fill | undefined; onChange: (f: Fill) => void; allowGradient: boolean }) {
  const gradient = isGradient(fill) ? fill : null;
  const [mode, setMode] = React.useState<"solid" | "gradient">(gradient ? "gradient" : "solid");
  const c1 = gradient?.colors[0]?.slice(0, 7) ?? solidOf(fill);
  const c2 = gradient?.colors[gradient.colors.length - 1]?.slice(0, 7) ?? "#7c3aed";
  const angle = gradient?.angle ?? 90;
  const safe = (c: string) => (/^#[0-9a-f]{6}$/i.test(c) ? c : "#000000");
  return (
    <div className="space-y-3">
      {allowGradient && (
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-background p-1">
          {(["solid", "gradient"] as const).map((m) => (
            <button key={m} onClick={() => { setMode(m); onChange(m === "solid" ? safe(c1) : { type: "linear", angle, colors: [safe(c1), safe(c2)] }); }} className={cn("rounded-md py-1 text-xs font-semibold capitalize", mode === m ? "bg-surface shadow-sm" : "text-muted")}>{m}</button>
          ))}
        </div>
      )}
      {mode === "solid" || !allowGradient ? (
        <label className="flex items-center gap-3 text-xs font-semibold text-subtle">
          <input type="color" value={safe(c1)} onChange={(e) => onChange(e.target.value)} className="h-9 w-12 cursor-pointer rounded-lg border border-border" aria-label="Colour" />
          {safe(c1)}
        </label>
      ) : (
        <>
          <div className="h-8 rounded-lg ring-1 ring-black/5" style={{ background: `linear-gradient(${angle - 90 + 180}deg, ${safe(c1)}, ${safe(c2)})` }} />
          <div className="flex gap-3">
            <input type="color" value={safe(c1)} onChange={(e) => onChange({ type: "linear", angle, colors: [e.target.value, safe(c2)] })} className="h-9 w-12 cursor-pointer rounded-lg border border-border" aria-label="Gradient start colour" />
            <input type="color" value={safe(c2)} onChange={(e) => onChange({ type: "linear", angle, colors: [safe(c1), e.target.value] })} className="h-9 w-12 cursor-pointer rounded-lg border border-border" aria-label="Gradient end colour" />
          </div>
          <RangeField label="Angle" value={Math.round(angle)} min={0} max={360} onChange={(v) => onChange({ type: "linear", angle: v, colors: [safe(c1), safe(c2)] })} />
        </>
      )}
    </div>
  );
}

function CropDialog({ obj, onClose, onApply }: { obj: MetaObject; onClose: () => void; onApply: (crop: { x: number; y: number; w: number; h: number }) => void }) {
  const inner = (obj as unknown as { getObjects?: () => MetaObject[] }).getObjects?.().find((o) => o.__part === "image") as unknown as { getElement: () => HTMLImageElement; width: number; height: number; cropX: number; cropY: number } | undefined;
  const el = inner?.getElement();
  const natW = el?.naturalWidth || el?.width || 1;
  const natH = el?.naturalHeight || el?.height || 1;
  const boxRatio = (inner?.width ?? 1) / (inner?.height ?? 1);
  const baseW = Math.min(natW, natH * boxRatio);
  const [zoom, setZoom] = React.useState(Math.round((baseW / (inner?.width ?? baseW)) * 100));
  const cw = baseW / (zoom / 100);
  const ch = cw / boxRatio;
  const [px, setPx] = React.useState(Math.round(((inner?.cropX ?? 0) / Math.max(1, natW - cw)) * 100) || 50);
  const [py, setPy] = React.useState(Math.round(((inner?.cropY ?? 0) / Math.max(1, natH - ch)) * 100) || 30);
  const crop = { x: ((natW - cw) * px) / 100, y: ((natH - ch) * py) / 100, w: cw, h: ch };
  return (
    <Dialog open onClose={onClose} title="Crop photograph" description="Adjust the framing. The original photo is never altered." footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={() => onApply(crop)}>Apply crop</Button></>}>
      {el && (
        <div className="mb-4 overflow-hidden rounded-xl bg-slate-900" style={{ aspectRatio: String(boxRatio) }}>
          <div
            className="h-full w-full"
            style={{ backgroundImage: `url(${el.src})`, backgroundSize: `${(natW / cw) * 100}% ${(natH / ch) * 100}%`, backgroundPosition: `${px}% ${py}%` }}
            role="img"
            aria-label="Crop preview"
          />
        </div>
      )}
      <div className="space-y-3">
        <RangeField label="Zoom %" value={zoom} min={100} max={300} onChange={setZoom} />
        <RangeField label="Horizontal" value={px} min={0} max={100} onChange={setPx} />
        <RangeField label="Vertical" value={py} min={0} max={100} onChange={setPy} />
      </div>
    </Dialog>
  );
}

function ExportDialog({ open, onClose, designId, name, width, height, getLayers }: { open: boolean; onClose: () => void; designId: string; name: string; width: number; height: number; getLayers: () => PosterLayer[] }) {
  const [format, setFormat] = React.useState<"png" | "jpg" | "pdf">("png");
  const [scale, setScale] = React.useState(2);
  const [busy, setBusy] = React.useState(false);
  const isA4 = Math.abs(width / height - 210 / 297) < 0.01 || Math.abs(width / height - 297 / 210) < 0.01;
  const file = name.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "poster";

  const run = async () => {
    setBusy(true);
    try {
      const { renderToDataURL } = await import("@/modules/poster-engine/render/fabric-renderer");
      const doc = { width, height, layers: getLayers() };
      const dataUrl = await renderToDataURL(doc, { format: format === "png" ? "png" : "jpeg", quality: 0.95, multiplier: scale });
      if (format === "pdf") {
        const { jsPDF } = await import("jspdf");
        const landscape = width > height;
        const pdf = isA4
          ? new jsPDF({ orientation: landscape ? "landscape" : "portrait", unit: "mm", format: "a4", compress: true })
          : new jsPDF({ orientation: landscape ? "landscape" : "portrait", unit: "px", format: [width, height], hotfixes: ["px_scaling"], compress: true });
        const pw = pdf.internal.pageSize.getWidth();
        const ph = pdf.internal.pageSize.getHeight();
        pdf.addImage(dataUrl, "JPEG", 0, 0, pw, ph, undefined, "FAST");
        pdf.setProperties({ title: name, creator: "RIXA AI STUDIO" });
        pdf.save(`${file}.pdf`);
      } else {
        const a = document.createElement("a");
        a.href = dataUrl;
        a.download = `${file}@${scale}x.${format}`;
        a.click();
      }
      api(`/api/designs/${designId}/download`, { method: "POST", json: { format, scale } }).catch(() => undefined);
      toast.success("Export ready");
      onClose();
    } catch (e) {
      toast.error(`Export failed: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title="Export poster" description="Rendered from the editable layers at full quality." footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={run} loading={busy}><Download /> Download</Button></>}>
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2">
          {(["png", "jpg", "pdf"] as const).map((f) => (
            <button key={f} onClick={() => setFormat(f)} aria-pressed={format === f} className={cn("rounded-xl border py-3 text-sm font-bold uppercase", format === f ? "border-royal-500 bg-royal-100 text-royal-700" : "border-border")}>{f}</button>
          ))}
        </div>
        <Field label="Resolution" htmlFor="scale">
          <Select id="scale" value={scale} onChange={(e) => setScale(Number(e.target.value))}>
            <option value={1}>Standard — {width} × {height}</option>
            <option value={2}>High — {width * 2} × {height * 2}{isA4 ? " (300 dpi print)" : ""}</option>
            <option value={3}>Ultra — {width * 3} × {height * 3}</option>
          </Select>
        </Field>
        {format === "pdf" && <p className="text-xs text-muted">{isA4 ? "Print-ready A4 page with the poster placed edge to edge." : "Single page sized to the poster."}</p>}
      </div>
    </Dialog>
  );
}
