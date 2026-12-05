"use client";

import { LogIn, Mail, UserPlus } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { Field, Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";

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
    const { error } = await createClient().auth.signInWithPassword({ email, password });
    if (error) {
      setError(error.message === "Invalid login credentials" ? "That email and password don't match an account." : error.message);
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
  const [done, setDone] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const router = useRouter();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) return setError("Use at least 8 characters for your password.");
    setBusy(true);
    setError(null);
    const { data, error } = await createClient().auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName }, emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard` },
    });
    setBusy(false);
    if (error) return setError(error.message);
    if (data.session) {
      router.replace("/dashboard");
      router.refresh();
    } else setDone(true);
  };

  if (done)
    return (
      <>
        <Heading title="Check your email" description={`We sent a confirmation link to ${email}. Open it to finish creating your account.`} />
        <Link href="/login" className="text-sm font-semibold text-royal-600 hover:underline">Back to sign in</Link>
      </>
    );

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
  const [sent, setSent] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await createClient().auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/auth/callback?next=/reset-password` });
    setBusy(false);
    if (error) setError(error.message);
    else setSent(true);
  };
  return (
    <>
      <Heading title="Reset your password" description="We'll email you a link to choose a new password." />
      {sent ? (
        <Notice tone="success">If an account exists for {email}, a reset link is on its way.</Notice>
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

export function ResetPasswordForm() {
  const router = useRouter();
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) return setError("Use at least 8 characters.");
    setBusy(true);
    const { error } = await createClient().auth.updateUser({ password });
    setBusy(false);
    if (error) return setError(error.message);
    router.replace("/dashboard");
  };
  return (
    <>
      <Heading title="Choose a new password" description="You're signed in from your reset link." />
      {error && <Notice tone="danger" className="mb-4">{error}</Notice>}
      <form onSubmit={submit} className="space-y-4">
        <Field label="New password" htmlFor="password" hint="At least 8 characters"><Input id="password" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <Button type="submit" className="w-full" loading={busy}>Update password</Button>
      </form>
    </>
  );
}
