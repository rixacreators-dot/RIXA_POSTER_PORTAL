"use client";

import { motion } from "framer-motion";
import * as React from "react";
import { cn } from "@/utils/cn";

export function Tabs<T extends string>({ value, onChange, items, className }: { value: T; onChange: (v: T) => void; items: { value: T; label: string; count?: number }[]; className?: string }) {
  const id = React.useId();
  return (
    <div role="tablist" className={cn("inline-flex rounded-xl border border-border bg-surface p-1 shadow-sm", className)}>
      {items.map((item) => (
        <button
          key={item.value}
          role="tab"
          aria-selected={value === item.value}
          onClick={() => onChange(item.value)}
          className={cn("relative rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors", value === item.value ? "text-white" : "text-muted hover:text-foreground")}
        >
          {value === item.value && <motion.span layoutId={`tab-${id}`} className="absolute inset-0 rounded-lg bg-gradient-to-r from-royal-600 to-violet-600" transition={{ type: "spring", stiffness: 400, damping: 34 }} />}
          <span className="relative">{item.label}{item.count !== undefined && <span className="ml-1.5 opacity-70">{item.count}</span>}</span>
        </button>
      ))}
    </div>
  );
}
