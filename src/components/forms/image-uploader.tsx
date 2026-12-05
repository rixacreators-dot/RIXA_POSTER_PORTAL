"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ImagePlus, Loader2, X } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { uploadAsset } from "@/lib/api/client";
import { cn } from "@/utils/cn";

export type UploadedImage = { id: string; url: string; name: string };

const ACCEPT = "image/png,image/jpeg,image/webp";
const MAX_MB = 10;

/** Uploads immediately to /api/assets/upload; the server re-validates type and size. */
export function ImageUploader({
  label,
  hint,
  kind,
  organizationId,
  value,
  onChange,
  max = 4,
  acceptSvg = false,
}: {
  label: string;
  hint?: string;
  kind: string;
  organizationId: string | null;
  value: UploadedImage[];
  onChange: (v: UploadedImage[]) => void;
  max?: number;
  acceptSvg?: boolean;
}) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [pending, setPending] = React.useState(0);
  const [dragging, setDragging] = React.useState(false);
  const valueRef = React.useRef(value);
  React.useLayoutEffect(() => {
    valueRef.current = value;
  }, [value]);

  const handleFiles = async (files: FileList | File[]) => {
    if (!organizationId) {
      toast.error("Select an organization first.");
      return;
    }
    const list = Array.from(files).slice(0, Math.max(0, max - value.length));
    if (list.length === 0) {
      toast.error(`You can add up to ${max} images here.`);
      return;
    }
    for (const file of list) {
      const okType = ACCEPT.split(",").includes(file.type) || (acceptSvg && file.type === "image/svg+xml");
      if (!okType) {
        toast.error(`${file.name}: use PNG, JPEG or WebP${acceptSvg ? " (or SVG)" : ""}.`);
        continue;
      }
      if (file.size > MAX_MB * 1024 * 1024) {
        toast.error(`${file.name} is larger than ${MAX_MB} MB.`);
        continue;
      }
      setPending((n) => n + 1);
      try {
        const asset = await uploadAsset(file, organizationId, kind);
        onChange([...valueRef.current, { id: asset.id, url: asset.public_url, name: asset.original_name ?? file.name }]);
      } catch (e) {
        toast.error(`${file.name}: ${(e as Error).message}`);
      } finally {
        setPending((n) => n - 1);
      }
    }
  };

  const inputId = React.useId();
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <label htmlFor={inputId} className="text-[13px] font-semibold text-foreground/85">{label}</label>
        <span className="text-[11px] text-subtle">{value.length}/{max}</span>
      </div>
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); handleFiles(e.dataTransfer.files); }}
        className={cn("flex flex-wrap gap-2.5 rounded-xl border border-dashed p-2.5 transition-colors", dragging ? "border-royal-500 bg-royal-100/50" : "border-border bg-background/50")}
      >
        <AnimatePresence initial={false}>
          {value.map((img) => (
            <motion.div key={img.id} layout initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.85 }} className="group relative h-20 w-20 overflow-hidden rounded-lg border border-border bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.url} alt={img.name} className="h-full w-full object-cover" />
              <button type="button" onClick={() => onChange(value.filter((v) => v.id !== img.id))} className="absolute right-1 top-1 rounded-md bg-navy-950/70 p-1 text-white opacity-0 transition group-hover:opacity-100 focus:opacity-100" aria-label={`Remove ${img.name}`}>
                <X className="h-3 w-3" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
        {Array.from({ length: pending }).map((_, i) => (
          <div key={`p${i}`} className="grid h-20 w-20 place-items-center rounded-lg border border-border bg-white">
            <Loader2 className="h-5 w-5 animate-spin text-royal-500" />
          </div>
        ))}
        {value.length + pending < max && (
          <button type="button" onClick={() => inputRef.current?.click()} className="flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-lg border border-border bg-white text-[11px] font-medium text-muted transition hover:border-royal-400 hover:text-royal-600">
            <ImagePlus className="h-5 w-5" />
            Add
          </button>
        )}
        <input id={inputId} ref={inputRef} type="file" accept={acceptSvg ? `${ACCEPT},image/svg+xml` : ACCEPT} multiple={max > 1} className="sr-only" onChange={(e) => { if (e.target.files) handleFiles(e.target.files); e.target.value = ""; }} />
      </div>
      {hint && <p className="mt-1.5 text-xs text-subtle">{hint}</p>}
    </div>
  );
}
