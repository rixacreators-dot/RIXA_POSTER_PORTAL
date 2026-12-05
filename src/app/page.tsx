import { ArrowRight, Brush, CheckCircle2, Layers, Lock, Shuffle, Sparkles, Wand2 } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

const FEATURES = [
  { icon: Wand2, title: "Autonomous design engine", body: "Understands the achievement, picks a category and tone, writes a creative brief, then composes several distinct concepts." },
  { icon: Shuffle, title: "Never the same layout twice", body: "A combination engine pairs coherent themes, layouts and typography, and avoids directions your institution has used recently." },
  { icon: Lock, title: "Branding protection", body: "Official logos keep their proportions, faces are never distorted, and admins can lock branding so it can't be moved." },
  { icon: Layers, title: "Fully editable layers", body: "Every text, photo, logo and decoration is a separate layer. Edit, crop, recolour, reorder and export PNG, JPG or PDF." },
  { icon: CheckCircle2, title: "Approval workflow", body: "Faculty submit, HODs and deans review, comment, approve or request changes, and approved designs are published as official." },
  { icon: Brush, title: "Honest by design", body: "The AI never invents facts. Text comes only from what you enter, and demo or fallback artwork is always labelled." },
];

export default function Home() {
  return (
    <div className="min-h-dvh bg-navy-950 text-white">
      <div className="pointer-events-none fixed -left-40 -top-40 h-[32rem] w-[32rem] animate-float rounded-full bg-royal-600/25 blur-3xl" />
      <div className="pointer-events-none fixed -right-40 top-1/3 h-[32rem] w-[32rem] animate-float rounded-full bg-violet-600/25 blur-3xl [animation-delay:-7s]" />

      <header className="relative mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-royal-500 via-violet-500 to-fuchsia-400"><Sparkles className="h-4.5 w-4.5" /></span>
          <span className="font-display text-lg font-bold">Campus Canvas AI</span>
        </Link>
        <nav className="flex items-center gap-2">
          <Link href="/login" className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-200 hover:bg-white/10">Sign in</Link>
          <Link href="/signup" className={buttonVariants({ size: "sm" })}>Get started</Link>
        </nav>
      </header>

      <main className="relative">
        <section className="mx-auto max-w-6xl px-6 pb-20 pt-16 text-center sm:pt-24">
          <p className="mx-auto mb-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-royal-400">University achievement posters</p>
          <h1 className="mx-auto max-w-4xl font-display text-4xl font-bold leading-[1.08] tracking-tight sm:text-6xl">
            Every achievement deserves a <span className="text-gradient">unique design.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-slate-300">
            Enter an achievement once. Campus Canvas AI designs several professional, on-brand appreciation posters, each with a different creative direction, all fully editable.
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Link href="/signup" className={buttonVariants({ size: "lg" })}>Create your first poster <ArrowRight /></Link>
            <Link href="/login" className={buttonVariants({ size: "lg", variant: "outline" }) + " border-white/20 bg-white/5 text-white hover:bg-white/10"}>Sign in</Link>
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl gap-4 px-6 pb-24 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="glass rounded-2xl p-6">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-royal-600 to-violet-600"><f.icon className="h-5 w-5" /></span>
              <h2 className="mt-4 font-display text-lg font-bold">{f.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">{f.body}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="relative border-t border-white/10 py-8 text-center text-xs text-slate-500">Campus Canvas AI · by RIXA AI STUDIO</footer>
    </div>
  );
}
