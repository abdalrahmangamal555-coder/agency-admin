import { first, run, uid } from "./db";
import { getSetting } from "./settings";

export const COOKIE = "aa_session";
const DAYS = 30;
const ITER = 100_000; // Workers' PBKDF2 maximum

const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b)));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function derive(password: string, salt: Uint8Array<ArrayBuffer>, iter: number) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, key, 256);
}
export async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ITER}$${b64(salt)}$${b64(await derive(password, salt, ITER))}`;
}
export async function verifyPassword(password: string, stored: string | null | undefined) {
  if (!stored) return false;
  const [, iter, salt, hash] = stored.split("$");
  const got = new Uint8Array(await derive(password, unb64(salt), Number(iter)));
  const want = unb64(hash);
  if (got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < got.length; i++) diff |= got[i] ^ want[i];
  return diff === 0;
}

export async function createSession(db: D1Database, userId: string | null, superAdmin: boolean) {
  const id = `${uid()}${uid()}`.replace(/-/g, "");
  const expiresAt = new Date(Date.now() + DAYS * 86400_000).toISOString();
  await run(db, "INSERT INTO Session (id, userId, isSuperAdmin, expiresAt) VALUES (?, ?, ?, ?)", id, userId, superAdmin ? 1 : 0, expiresAt);
  return id;
}
export const sessionCookie = (id: string, secure: boolean) =>
  `${COOKIE}=${id}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${DAYS * 86400}${secure ? "; Secure" : ""}`;
export const clearCookie = `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;

export function readCookie(header: string | null | undefined) {
  return header?.split(/;\s*/).find((p) => p.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) || null;
}

export interface Viewer { userId: string | null; role: "OWNER" | "ADMIN" | "MEMBER"; name: string; email: string | null; superAdmin: boolean }

export async function getViewer(db: D1Database, sid: string | null): Promise<Viewer | null> {
  if (!sid) return null;
  const s = await first<{ userId: string | null; isSuperAdmin: number; expiresAt: string; email: string | null; name: string | null; role: string | null }>(db,
    "SELECT s.userId, s.isSuperAdmin, s.expiresAt, u.email, u.name, u.role FROM Session s LEFT JOIN User u ON u.id = s.userId WHERE s.id = ?", sid);
  if (!s || s.expiresAt < new Date().toISOString()) return null;
  if (s.isSuperAdmin) return { userId: null, role: "OWNER", name: "Super Admin", email: null, superAdmin: true };
  if (!s.userId || !s.role) return null;
  return { userId: s.userId, role: s.role as Viewer["role"], name: s.name || s.email || "Team member", email: s.email, superAdmin: false };
}

export const setupRequired = async (db: D1Database) => !(await getSetting(db, "super_admin_password_hash"));
