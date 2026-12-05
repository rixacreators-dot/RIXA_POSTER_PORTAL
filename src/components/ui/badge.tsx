import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { cn } from "@/utils/cn";

const badge = cva("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset whitespace-nowrap", {
  variants: {
    tone: {
      neutral: "bg-slate-50 text-slate-600 ring-slate-200",
      blue: "bg-royal-100 text-royal-700 ring-royal-400/30",
      violet: "bg-violet-100 text-violet-600 ring-violet-400/30",
      green: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
      amber: "bg-amber-50 text-amber-700 ring-amber-600/25",
      red: "bg-rose-50 text-rose-700 ring-rose-600/20",
      dark: "bg-navy-900 text-white ring-navy-700",
    },
  },
  defaultVariants: { tone: "neutral" },
});

export function Badge({ className, tone, ...props }: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badge>) {
  return <span className={cn(badge({ tone }), className)} {...props} />;
}

const STATUS_TONE: Record<string, VariantProps<typeof badge>["tone"]> = {
  draft: "neutral", generated: "blue", submitted: "violet", under_review: "amber", approved: "green", rejected: "red", published: "dark",
  queued: "neutral", running: "blue", succeeded: "green", partial: "amber", failed: "red", pending: "violet", changes_requested: "amber",
};

export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={STATUS_TONE[status] ?? "neutral"}>{status.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase())}</Badge>;
}
