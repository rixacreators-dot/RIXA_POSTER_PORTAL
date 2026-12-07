import Image from "next/image";
import Link from "next/link";
import logo from "../../../public/brand/rixa-logo.png";
import { cn } from "@/utils/cn";

export const BRAND_NAME = "RIXA AI STUDIO";

/** RIXA logo on a white tile, so its colours stay true on dark and light backgrounds. */
export function BrandLogo({ size = "md", className }: { size?: "sm" | "md" | "lg"; className?: string }) {
  const box = { sm: "h-8 w-11", md: "h-10 w-14", lg: "h-12 w-16" }[size];
  return (
    <span className={cn("grid shrink-0 place-items-center rounded-xl bg-white p-1 shadow-sm ring-1 ring-black/5", box, className)}>
      <Image src={logo} alt="RIXA" className="h-full w-auto object-contain" priority sizes="64px" />
    </span>
  );
}

/** Logo + "RIXA / AI STUDIO" wordmark. `tone` is the background it sits on. */
export function Brand({ href = "/", tone = "dark", size = "md", suffix, className }: { href?: string; tone?: "dark" | "light"; size?: "sm" | "md" | "lg"; suffix?: string; className?: string }) {
  return (
    <Link href={href} className={cn("flex items-center gap-2.5", className)} aria-label={BRAND_NAME}>
      <BrandLogo size={size} />
      <span className="leading-tight">
        <span className={cn("block font-display font-bold tracking-tight", size === "sm" ? "text-[15px]" : "text-lg", tone === "dark" ? "text-white" : "text-foreground")}>
          RIXA{suffix && <span className={cn("ml-1.5 font-semibold", tone === "dark" ? "text-slate-400" : "text-muted")}>{suffix}</span>}
        </span>
        <span className={cn("block text-[10px] font-semibold uppercase tracking-[0.22em]", tone === "dark" ? "text-royal-400" : "text-royal-600")}>AI Studio</span>
      </span>
    </Link>
  );
}
