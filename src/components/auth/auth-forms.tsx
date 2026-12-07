"use client";

import { LogIn, Mail, UserPlus } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { Field, Input } from "@/components/ui/input";
import { api } from "@/lib/api/client";

const safeNext = (v: string | null) => (v && v.startsWith("/") && !v.startsWith("//") ? v : "/dashboard");

function Heading({ title, description }: { title: string; description: string }) {
  return (
    <div className="mb-8">
      <h1 className="font-display text-2xl font-bold tracking-tight">{title}</h1>
      <p className="mt-1.5 text-sm text-muted">{description}</p>
    </div>
  );
}

export function LoginForm() {
  const router = useRouter();
  const sp = useSearchParams();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(sp.get("error"));
  const [busy, setBusy] = React.useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/auth/login", { method: "POST", json: { email, password } });
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
      return;
    }
    router.replace(safeNext(sp.get("next")));
    router.refresh();
  };

  return (
    <>
      <Heading title="Welcome back" description="Sign in to create and manage achievement posters." />
      {error && <Notice tone="danger" className="mb-4">{error}</Notice>}
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email" htmlFor="email"><Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Password" htmlFor="password"><Input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <div className="flex justify-end"><Link href="/forgot-password" className="text-sm font-medium text-royal-600 hover:underline">Forgot password?</Link></div>
        <Button type="submit" className="w-full" loading={busy}><LogIn /> Sign in</Button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">New here? <Link href="/signup" className="font-semibold text-royal-600 hover:underline">Create an account</Link></p>
    </>
  );
}

export function SignupForm() {
  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const router = useRouter();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) return setError("Use at least 8 characters for your password.");
    setBusy(true);
    setError(null);
    try {
      await api("/api/auth/signup", { method: "POST", json: { fullName, email, password } });
    } catch (err) {
      setBusy(false);
      return setError((err as Error).message);
    }
    router.replace("/dashboard");
    router.refresh();
  };

  return (
    <>
      <Heading title="Create your account" description="Your administrator assigns your organization and role after you sign up." />
      {error && <Notice tone="danger" className="mb-4">{error}</Notice>}
      <form onSubmit={submit} className="space-y-4">
        <Field label="Full name" htmlFor="name"><Input id="name" autoComplete="name" required value={fullName} onChange={(e) => setFullName(e.target.value)} /></Field>
        <Field label="Email" htmlFor="email"><Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Password" htmlFor="password" hint="At least 8 characters"><Input id="password" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <Button type="submit" className="w-full" loading={busy}><UserPlus /> Create account</Button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">Already have an account? <Link href="/login" className="font-semibold text-royal-600 hover:underline">Sign in</Link></p>
    </>
  );
}

export function ForgotPasswordForm() {
  const [email, setEmail] = React.useState("");
  const [sent, setSent] = React.useState<null | "email" | "admin">(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ emailEnabled: boolean }>("/api/auth/forgot-password", { method: "POST", json: { email } });
      setSent(res.emailEnabled ? "email" : "admin");
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  };
  return (
    <>
      <Heading title="Reset your password" description="We'll email you a link to choose a new password." />
      {sent === "email" ? (
        <Notice tone="success">If an account exists for {email}, a reset link is on its way. It expires in 2 hours.</Notice>
      ) : sent === "admin" ? (
        <Notice tone="info">Password reset emails aren&apos;t enabled on this installation. Ask your administrator to send you a reset link from Administration → Users.</Notice>
      ) : (
        <>
          {error && <Notice tone="danger" className="mb-4">{error}</Notice>}
          <form onSubmit={submit} className="space-y-4">
            <Field label="Email" htmlFor="email"><Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
            <Button type="submit" className="w-full" loading={busy}><Mail /> Send reset link</Button>
          </form>
        </>
      )}
      <p className="mt-6 text-center text-sm"><Link href="/login" className="font-semibold text-royal-600 hover:underline">Back to sign in</Link></p>
    </>
  );
}

/** Handles both invite links (first password) and password-reset links: /reset-password?token=… */
export function ResetPasswordForm() {
  const router = useRouter();
  const token = useSearchParams().get("token") ?? "";
  const [info, setInfo] = React.useState<{ purpose: "invite" | "reset"; email: string; fullName: string | null } | null>(null);
  const [linkError, setLinkError] = React.useState<string | null>(token ? null : "This page needs the link from your invitation or reset email.");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!token) return;
    let live = true;
    api<{ purpose: "invite" | "reset"; email: string; fullName: string | null }>(`/api/auth/token?token=${encodeURIComponent(token)}`)
      .then((r) => live && setInfo(r))
      .catch((err: Error) => live && setLinkError(err.message));
    return () => {
      live = false;
    };
  }, [token]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) return setError("Use at least 8 characters.");
    setBusy(true);
    setError(null);
    try {
      await api("/api/auth/reset-password", { method: "POST", json: { token, password } });
    } catch (err) {
      setBusy(false);
      return setError((err as Error).message);
    }
    router.replace("/dashboard");
    router.refresh();
  };

  if (linkError)
    return (
      <>
        <Heading title="Link not valid" description={linkError} />
        <p className="text-sm"><Link href="/forgot-password" className="font-semibold text-royal-600 hover:underline">Request a new reset link</Link> · <Link href="/login" className="font-semibold text-royal-600 hover:underline">Sign in</Link></p>
      </>
    );
  if (!info) return <Heading title="Checking your link…" description="One moment." />;

  const invite = info.purpose === "invite";
  return (
    <>
      <Heading
        title={invite ? `Welcome${info.fullName ? `, ${info.fullName}` : ""}` : "Choose a new password"}
        description={invite ? `Choose a password to activate ${info.email}.` : `Set a new password for ${info.email}.`}
      />
      {error && <Notice tone="danger" className="mb-4">{error}</Notice>}
      <form onSubmit={submit} className="space-y-4">
        <Field label={invite ? "Password" : "New password"} htmlFor="password" hint="At least 8 characters"><Input id="password" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <Button type="submit" className="w-full" loading={busy}>{invite ? "Activate account" : "Update password"}</Button>
      </form>
    </>
  );
}
