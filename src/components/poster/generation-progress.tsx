"use client";

import { motion } from "framer-motion";
import { Brain, Check, ImageIcon, Layers, Palette, ScanText, Sparkles } from "lucide-react";
import { cn } from "@/utils/cn";

const STEPS = [
  { at: 5, label: "Understanding the achievement", icon: ScanText },
  { at: 18, label: "Writing the design brief", icon: Brain },
  { at: 26, label: "Choosing distinct creative directions", icon: Palette },
  { at: 30, label: "Generating artwork", icon: ImageIcon },
  { at: 84, label: "Placing text, logos & photographs", icon: Layers },
  { at: 100, label: "Validating hierarchy & saving", icon: Sparkles },
];

/** The "AI thinking" visualiser — driven entirely by the real job status from the server. */
export function GenerationProgress({ progress, stage, mode, status }: { progress: number; stage: string; mode: "ai" | "demo"; status: string }) {
  const failed = status === "failed";
  return (
    <div className="relative overflow-hidden rounded-3xl bg-navy-950 p-8 text-white sm:p-10">
      <div className="pointer-events-none absolute inset-0">
        {[0, 1, 2].map((i) => (
          <motion.div
            key={i}
            className={cn("absolute h-72 w-72 rounded-full blur-3xl", ["bg-royal-600/40", "bg-violet-600/40", "bg-fuchsia-500/25"][i])}
            animate={{ x: [0, 60, -40, 0], y: [0, -40, 30, 0], scale: [1, 1.15, 0.95, 1] }}
            transition={{ duration: 10 + i * 3, repeat: Infinity, ease: "easeInOut" }}
            style={{ left: `${10 + i * 30}%`, top: `${i % 2 ? 30 : -10}%` }}
          />
        ))}
      </div>
      <div className="relative grid gap-10 lg:grid-cols-[1fr_1.1fr] lg:items-center">
        <div className="flex flex-col items-center text-center lg:items-start lg:text-left">
          <div className="relative mb-6 h-28 w-28">
            <motion.div className="absolute inset-0 rounded-full border-2 border-dashed border-royal-400/60" animate={{ rotate: 360 }} transition={{ duration: 12, repeat: Infinity, ease: "linear" }} />
            <motion.div className="absolute inset-3 rounded-full border border-violet-400/50" animate={{ rotate: -360 }} transition={{ duration: 8, repeat: Infinity, ease: "linear" }} />
            <motion.div className="absolute inset-6 grid place-items-center rounded-full bg-gradient-to-br from-royal-500 to-violet-500 shadow-[0_0_60px_rgba(139,92,246,0.6)]" animate={{ scale: failed ? 1 : [1, 1.08, 1] }} transition={{ duration: 1.8, repeat: Infinity }}>
              <Sparkles className="h-7 w-7" />
            </motion.div>
          </div>
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-royal-400">{mode === "demo" ? "Demo mode · no AI provider" : "Autonomous design engine"}</p>
          <h2 className="mt-2 font-display text-2xl font-bold" aria-live="polite">{failed ? "Generation failed" : stage}</h2>
          <div className="mt-6 h-2 w-full max-w-sm overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Generation progress">
            <motion.div className={cn("h-full rounded-full", failed ? "bg-danger" : "bg-gradient-to-r from-royal-400 via-violet-400 to-fuchsia-400")} animate={{ width: `${Math.max(4, progress)}%` }} transition={{ type: "spring", stiffness: 60, damping: 18 }} />
          </div>
          <p className="mt-2 text-sm text-slate-400">{progress}%</p>
        </div>
        <ol className="space-y-3">
          {STEPS.map((s, i) => {
            const next = STEPS[i + 1]?.at ?? 101;
            const done = progress >= next || progress === 100;
            const current = !done && progress >= s.at;
            return (
              <li key={s.label} className={cn("flex items-center gap-3 rounded-xl border px-4 py-3 transition-colors", done ? "border-emerald-400/30 bg-emerald-400/10" : current ? "border-royal-400/50 bg-white/10" : "border-white/10 bg-white/[0.03] text-slate-400")}>
                <span className={cn("grid h-8 w-8 place-items-center rounded-lg", done ? "bg-emerald-400/20 text-emerald-300" : current ? "bg-royal-500/30 text-white" : "bg-white/5")}>
                  {done ? <Check className="h-4 w-4" /> : <s.icon className={cn("h-4 w-4", current && "animate-pulse")} />}
                </span>
                <span className="text-sm font-medium">{s.label}</span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
