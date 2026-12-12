export class ApiError extends Error {
  constructor(public status: number, public body: { error?: string; integration?: string }) {
    super(body.error ?? `Request failed (${status})`);
  }
  get notConfigured() {
    return this.body.error === "not_configured";
  }
}

export async function api<T = unknown>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: init?.method ?? (init?.body !== undefined ? "POST" : "GET"),
    headers: init?.body !== undefined ? { "content-type": "application/json" } : undefined,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    credentials: "same-origin",
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (res.status === 401 && !path.startsWith("/auth")) window.dispatchEvent(new Event("auth:required"));
  if (!res.ok) throw new ApiError(res.status, data ?? {});
  return data as T;
}
