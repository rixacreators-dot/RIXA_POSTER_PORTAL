import "server-only";
import { isEmailConfigured, publicEnv, serverEnv } from "@/lib/env";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/**
 * Sends transactional email through Resend when RESEND_API_KEY and EMAIL_FROM are set.
 * Returns false (without throwing) when email is not configured or delivery fails,
 * so callers can fall back to showing a copyable link to an administrator.
 */
export async function sendEmail(to: string, subject: string, heading: string, body: string, action: { label: string; url: string }) {
  if (!isEmailConfigured()) return false;
  const env = serverEnv();
  const html = `<!doctype html><body style="font-family:Inter,Arial,sans-serif;background:#f6f7fb;padding:32px">
  <div style="max-width:520px;margin:auto;background:#fff;border-radius:16px;padding:32px">
  <p style="font-weight:700;color:#2450e0;margin:0 0 16px">RIXA AI STUDIO</p>
  <h1 style="font-size:20px;margin:0 0 12px;color:#0b1230">${esc(heading)}</h1>
  <p style="color:#5b6488;line-height:1.6">${esc(body)}</p>
  <p style="margin:28px 0"><a href="${esc(action.url)}" style="background:#2450e0;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600">${esc(action.label)}</a></p>
  <p style="color:#8a92b2;font-size:12px">If the button doesn't work, open: ${esc(action.url)}</p>
  </div></body>`;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.resendApiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env.emailFrom, to: [to], subject, html }),
    });
    if (!res.ok) console.warn("[email] delivery failed", res.status, await res.text().catch(() => ""));
    return res.ok;
  } catch (err) {
    console.warn("[email] delivery failed", (err as Error).message);
    return false;
  }
}

export const appLink = (path: string) => `${publicEnv.siteUrl}${path}`;
