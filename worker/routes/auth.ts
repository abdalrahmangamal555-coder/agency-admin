import { Hono } from "hono";
import type { AppEnv } from "../env";
import { all, first, insert, run, update } from "../lib/db";
import { getSetting, setSetting } from "../lib/settings";
import { clearCookie, createSession, getViewer, hashPassword, readCookie, sessionCookie, setupRequired, verifyPassword } from "../lib/auth";

const MIN = 8;
const secure = (url: string) => url.startsWith("https://");
const ROLES = ["OWNER", "ADMIN", "MEMBER"];

export const auth = new Hono<AppEnv>()
  .get("/me", async (c) => {
    const viewer = await getViewer(c.env.DB, readCookie(c.req.header("cookie")));
    return c.json({ viewer, setupRequired: await setupRequired(c.env.DB) });
  })
  /** First run only: choose the Super Admin password (no default password exists anywhere). */
  .post("/setup", async (c) => {
    if (!(await setupRequired(c.env.DB))) return c.json({ error: "Already set up" }, 409);
    const { password } = await c.req.json<{ password: string }>();
    if (!password || password.length < MIN) return c.json({ error: `Use at least ${MIN} characters` }, 400);
    await setSetting(c.env.DB, "super_admin_password_hash", await hashPassword(password));
    const sid = await createSession(c.env.DB, null, true);
    c.header("Set-Cookie", sessionCookie(sid, secure(c.req.url)));
    return c.json({ ok: true });
  })
  .post("/login", async (c) => {
    const { email, password } = await c.req.json<{ email: string; password: string }>();
    const u = await first<{ id: string; passwordHash: string }>(c.env.DB, "SELECT id, passwordHash FROM User WHERE email = ? COLLATE NOCASE", (email ?? "").trim());
    if (!u || !(await verifyPassword(password ?? "", u.passwordHash))) return c.json({ error: "Wrong email or password" }, 401);
    await run(c.env.DB, "UPDATE User SET lastLoginAt = ? WHERE id = ?", new Date().toISOString(), u.id);
    const sid = await createSession(c.env.DB, u.id, false);
    c.header("Set-Cookie", sessionCookie(sid, secure(c.req.url)));
    return c.json({ ok: true });
  })
  .post("/super", async (c) => {
    const { password } = await c.req.json<{ password: string }>();
    if (!(await verifyPassword(password ?? "", await getSetting(c.env.DB, "super_admin_password_hash")))) return c.json({ error: "Wrong Super Admin password" }, 401);
    const sid = await createSession(c.env.DB, null, true);
    c.header("Set-Cookie", sessionCookie(sid, secure(c.req.url)));
    return c.json({ ok: true });
  })
  .post("/logout", async (c) => {
    const sid = readCookie(c.req.header("cookie"));
    if (sid) await run(c.env.DB, "DELETE FROM Session WHERE id = ?", sid);
    c.header("Set-Cookie", clearCookie);
    return c.json({ ok: true });
  })

  /* ── Below: management (middleware already guarantees a signed-in OWNER/ADMIN for /auth/users and /auth/super-password) ── */
  .get("/users", async (c) => c.json(await all(c.env.DB, "SELECT id, email, name, role, lastLoginAt, createdAt FROM User ORDER BY createdAt")))
  .post("/users", async (c) => {
    const b = await c.req.json<{ email: string; name?: string; password: string; role?: string }>();
    const email = (b.email ?? "").trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) return c.json({ error: "Enter a valid email" }, 400);
    if (!b.password || b.password.length < MIN) return c.json({ error: `Password needs at least ${MIN} characters` }, 400);
    const role = ROLES.includes(b.role ?? "") ? b.role! : "MEMBER";
    if (role === "OWNER" && c.get("role") !== "OWNER") return c.json({ error: "Only an owner can create owners" }, 403);
    if (await first(c.env.DB, "SELECT id FROM User WHERE email = ?", email)) return c.json({ error: "That email already has a login" }, 409);
    const id = await insert(c.env.DB, "User", { email, name: b.name?.trim() || null, passwordHash: await hashPassword(b.password), role });
    return c.json(await first(c.env.DB, "SELECT id, email, name, role, lastLoginAt, createdAt FROM User WHERE id = ?", id), 201);
  })
  .patch("/users/:id", async (c) => {
    const id = c.req.param("id");
    const b = await c.req.json<{ name?: string; role?: string; password?: string }>();
    const data: Record<string, unknown> = {};
    if (b.name !== undefined) data.name = b.name.trim() || null;
    if (b.role !== undefined) {
      if (!ROLES.includes(b.role)) return c.json({ error: "Invalid role" }, 400);
      if (b.role === "OWNER" && c.get("role") !== "OWNER") return c.json({ error: "Only an owner can grant owner" }, 403);
      data.role = b.role;
    }
    if (b.password) {
      if (b.password.length < MIN) return c.json({ error: `Password needs at least ${MIN} characters` }, 400);
      data.passwordHash = await hashPassword(b.password);
      await run(c.env.DB, "DELETE FROM Session WHERE userId = ?", id); // sign out everywhere
    }
    await update(c.env.DB, "User", id, data, ["name", "role", "passwordHash"]);
    return c.json({ ok: true });
  })
  .delete("/users/:id", async (c) => {
    if (c.get("userId") === c.req.param("id")) return c.json({ error: "You can't delete your own login" }, 400);
    await run(c.env.DB, "DELETE FROM User WHERE id = ?", c.req.param("id"));
    return c.json({ ok: true });
  })
  .put("/super-password", async (c) => {
    if (c.get("role") !== "OWNER") return c.json({ error: "Only an owner can change the Super Admin password" }, 403);
    const { current, password } = await c.req.json<{ current: string; password: string }>();
    if (!(await verifyPassword(current ?? "", await getSetting(c.env.DB, "super_admin_password_hash")))) return c.json({ error: "Current password is wrong" }, 401);
    if (!password || password.length < MIN) return c.json({ error: `Use at least ${MIN} characters` }, 400);
    await setSetting(c.env.DB, "super_admin_password_hash", await hashPassword(password));
    await run(c.env.DB, "DELETE FROM Session WHERE isSuperAdmin = 1"); // old super-admin sessions end
    const sid = await createSession(c.env.DB, null, true);
    c.header("Set-Cookie", sessionCookie(sid, secure(c.req.url)));
    return c.json({ ok: true });
  });
