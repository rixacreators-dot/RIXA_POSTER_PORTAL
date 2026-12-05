"use client";

import { ImageOff } from "lucide-react";
import * as React from "react";
import { api } from "@/lib/api/client";
import type { PosterLayer } from "@/types/poster";
import { cn } from "@/utils/cn";

/* Render queue: at most two Fabric renders at a time keeps galleries responsive. */
let active = 0;
const waiting: (() => void)[] = [];
async function withSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (active >= 2) await new Promise<void>((r) => waiting.push(r));
  active++;
  try {
    return await fn();
  } finally {
    active--;
    waiting.shift()?.();
  }
}

const memoryCache = new Map<string, string>();

export function PosterPreview({
  designId,
  thumbnailUrl,
  width,
  height,
  layers,
  version,
  className,
  cacheThumbnail = true,
  alt = "Poster preview",
}: {
  designId: string;
  thumbnailUrl?: string | null;
  width: number;
  height: number;
  layers?: PosterLayer[];
  version?: number;
  className?: string;
  cacheThumbnail?: boolean;
  alt?: string;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const cacheKey = `${designId}:${version ?? 0}:${layers ? layers.length : "remote"}`;
  const [src, setSrc] = React.useState<string | null>(thumbnailUrl ?? memoryCache.get(cacheKey) ?? null);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    if (thumbnailUrl && !layers) {
      setSrc(thumbnailUrl);
      return;
    }
    const cached = memoryCache.get(cacheKey);
    if (cached) {
      setSrc(cached);
      return;
    }
    const el = ref.current;
    if (!el) return;
    let cancelled = false;
    const observer = new IntersectionObserver(
      async (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        observer.disconnect();
        try {
          const url = await withSlot(async () => {
            const docLayers = layers ?? (await api<{ layers: PosterLayer[] }>(`/api/designs/${designId}`)).layers;
            const { renderToDataURL, dataUrlToBlob } = await import("@/modules/poster-engine/render/fabric-renderer");
            const multiplier = Math.min(1, 640 / width);
            const dataUrl = await renderToDataURL({ width, height, layers: docLayers }, { format: "jpeg", quality: 0.82, multiplier });
            if (cacheThumbnail && !layers) {
              const form = new FormData();
              form.append("file", new File([dataUrlToBlob(dataUrl)], "thumb.jpg", { type: "image/jpeg" }));
              fetch(`/api/designs/${designId}/thumbnail`, { method: "POST", body: form }).catch(() => undefined);
            }
            return dataUrl;
          });
          memoryCache.set(cacheKey, url);
          if (!cancelled) setSrc(url);
        } catch {
          if (!cancelled) setFailed(true);
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(el);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [cacheKey, designId, thumbnailUrl, layers, width, height, cacheThumbnail]);

  return (
    <div ref={ref} className={cn("relative overflow-hidden bg-slate-100", className)} style={{ aspectRatio: `${width} / ${height}` }}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} className="h-full w-full object-cover" draggable={false} />
      ) : failed ? (
        <div className="grid h-full place-items-center text-subtle">
          <ImageOff className="h-6 w-6" />
        </div>
      ) : (
        <div className="skeleton h-full w-full rounded-none" />
      )}
    </div>
  );
}
