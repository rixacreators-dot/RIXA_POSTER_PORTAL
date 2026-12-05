"use client";

/** Typed fetch wrapper for the app's REST API. Throws ApiClientError with the server's message. */
export class ApiClientError extends Error {
  constructor(message: string, readonly status: number, readonly details?: unknown) {
    super(message);
  }
}

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = init;
  const res = await fetch(path, {
    ...rest,
    headers: json !== undefined ? { "Content-Type": "application/json", ...headers } : headers,
    body: json !== undefined ? JSON.stringify(json) : rest.body,
    cache: "no-store",
  });
  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    const details = payload?.error?.details;
    const first = Array.isArray(details) && details[0]?.message ? `: ${details[0].message}` : "";
    throw new ApiClientError((payload?.error?.message ?? `Request failed (${res.status})`) + (payload?.error?.message === "Validation failed" ? first : ""), res.status, details);
  }
  return payload?.data as T;
}

export async function uploadAsset(file: File, organizationId: string, kind: string, projectId?: string) {
  const form = new FormData();
  form.append("file", file);
  form.append("organizationId", organizationId);
  form.append("kind", kind);
  if (projectId) form.append("projectId", projectId);
  return api<{ id: string; public_url: string; width: number | null; height: number | null; original_name: string }>("/api/assets/upload", { method: "POST", body: form });
}
