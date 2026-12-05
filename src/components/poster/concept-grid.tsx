"use client";

import { motion } from "framer-motion";
import { Check, PenTool } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/utils/cn";
import { ArtworkBadge } from "./artwork-badge";
import { PosterPreview } from "./poster-preview";

export type ConceptSummary = {
  id: string;
  name: string;
  concept_index: number;
  width: number;
  height: number;
  thumbnail_url: string | null;
  artwork_source: string;
  version?: number;
  design_spec: { themeName?: string; layoutName?: string; typographyName?: string; brief?: { category?: string } };
};

export function ConceptGrid({ designs, selectedId, onSelect }: { designs: ConceptSummary[]; selectedId?: string | null; onSelect?: (id: string) => void }) {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
      {designs.map((d, i) => {
        const selected = selectedId === d.id;
        return (
          <motion.div
            key={d.id}
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ delay: i * 0.07, type: "spring", stiffness: 260, damping: 26 }}
            className={cn("group overflow-hidden rounded-2xl border bg-surface shadow-card transition-shadow hover:shadow-lift", selected ? "border-royal-500 ring-4 ring-royal-500/15" : "border-border")}
          >
            <div className="relative">
              <PosterPreview designId={d.id} thumbnailUrl={d.thumbnail_url} width={d.width} height={d.height} version={d.version} alt={d.name} />
              <span className="absolute left-3 top-3 rounded-full bg-navy-950/75 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">Concept {d.concept_index + 1}</span>
              {selected && (
                <span className="absolute right-3 top-3 grid h-7 w-7 place-items-center rounded-full bg-royal-600 text-white shadow"><Check className="h-4 w-4" /></span>
              )}
            </div>
            <div className="space-y-3 p-4">
              <div>
                <p className="truncate font-display text-sm font-semibold">{d.design_spec.themeName ?? d.name}</p>
                <p className="truncate text-xs text-muted">{[d.design_spec.layoutName, d.design_spec.typographyName].filter(Boolean).join(" · ")}</p>
              </div>
              <ArtworkBadge source={d.artwork_source} />
              <div className="flex gap-2">
                <Link href={`/poster-editor/${d.id}`} className={cn(buttonVariants({ size: "sm" }), "flex-1")}>
                  <PenTool /> Edit
                </Link>
                {onSelect && (
                  <button onClick={() => onSelect(d.id)} className={cn(buttonVariants({ variant: "secondary", size: "sm" }))} aria-pressed={selected}>
                    {selected ? "Selected" : "Select"}
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
