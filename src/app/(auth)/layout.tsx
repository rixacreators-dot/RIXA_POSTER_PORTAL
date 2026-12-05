import { Sparkles } from "lucide-react";
import Link from "next/link";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="relative grid min-h-dvh lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-navy-950 p-12 text-white lg:flex lg:flex-col">
        <div className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 animate-float rounded-full bg-royal-600/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -right-24 h-96 w-96 animate-float rounded-full bg-violet-600/30 blur-3xl [animation-delay:-6s]" />
        <Link href="/" className="relative flex items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-royal-500 via-violet-500 to-fuchsia-400"><Sparkles className="h-5 w-5" /></span>
          <span className="font-display text-lg font-bold">Campus Canvas AI</span>
        </Link>
        <div className="relative mt-auto max-w-md">
          <p className="font-display text-4xl font-bold leading-tight">Every achievement deserves a <span className="text-gradient">unique design.</span></p>
          <p className="mt-4 text-slate-300">Turn faculty and student achievements into professional, on-brand appreciation posters, with several distinct concepts every time.</p>
        </div>
        <p className="relative mt-10 text-xs tracking-wide text-slate-500">by RIXA AI STUDIO</p>
      </aside>
      <main className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-sm">{children}</div>
      </main>
    </div>
  );
}
