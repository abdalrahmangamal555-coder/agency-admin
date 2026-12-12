import { useState } from "react";
import { KeyRound, Plus, Trash2, UserPlus } from "lucide-react";
import { Avatar } from "../../components/Avatar";
import { Button, Card, Confirm, Field, Input, Modal, Select } from "../../components/ui";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { useAuth, isAdmin } from "../../lib/auth";
import { relTime } from "../../lib/format";

interface User { id: string; email: string; name: string | null; role: "OWNER" | "ADMIN" | "MEMBER"; lastLoginAt: string | null; createdAt: string }
const ROLE_INFO = { OWNER: "Owner — everything", ADMIN: "Admin — everything except the Super Admin password", MEMBER: "Member — all tabs, can't change settings or logins" };

export function TeamAccess() {
  const { viewer } = useAuth();
  if (!isAdmin(viewer)) return <Card><p className="text-[14px] text-fg-2">Only owners and admins can manage team access.</p></Card>;
  return (
    <div className="grid gap-5">
      <Logins />
      {viewer?.role === "OWNER" && <SuperPassword />}
    </div>
  );
}

function Logins() {
  const { viewer } = useAuth();
  const { data, reload } = useApi<User[]>("/auth/users");
  const [form, setForm] = useState<{ email: string; name: string; password: string; role: string } | null>(null);
  const [reset, setReset] = useState<User | null>(null);
  const [newPw, setNewPw] = useState("");
  const [del, setDel] = useState<User | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function create() {
    setBusy(true); setErr(null);
    try { await api("/auth/users", { body: form }); setForm(null); reload(); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  async function doReset() {
    setBusy(true); setErr(null);
    try { await api(`/auth/users/${reset!.id}`, { method: "PATCH", body: { password: newPw } }); setReset(null); setNewPw(""); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <Card title="Team logins" action={<Button size="sm" variant="primary" onClick={() => { setErr(null); setForm({ email: "", name: "", password: "", role: "MEMBER" }); }}><UserPlus size={14} /> Create login</Button>}>
      <p className="mb-4 text-[13px] text-fg-2">Give each team member their own login so they can use Agency Admin from anywhere. Share the password with them privately.</p>
      {!data?.length ? <p className="text-[14px] text-fg-2">No team logins yet. You're signed in with Super Admin Access.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-[13px]">
            <thead><tr className="text-left text-fg-2">{["Person", "Role", "Last sign-in", ""].map((h) => <th key={h} className="pb-2 font-medium">{h}</th>)}</tr></thead>
            <tbody>
              {data.map((u) => (
                <tr key={u.id} className="border-t-[0.5px] border-line">
                  <td className="py-2.5"><span className="flex items-center gap-2.5"><Avatar name={u.name || u.email} size={28} /><span><span className="block font-medium">{u.name || u.email}</span>{u.name && <span className="text-[12px] text-fg-2">{u.email}</span>}</span></span></td>
                  <td>
                    <Select className="w-32" value={u.role} disabled={u.role === "OWNER" && viewer?.role !== "OWNER"}
                      onChange={async (e) => { await api(`/auth/users/${u.id}`, { method: "PATCH", body: { role: e.target.value } }); reload(); }}>
                      {(viewer?.role === "OWNER" || u.role === "OWNER" ? ["OWNER", "ADMIN", "MEMBER"] : ["ADMIN", "MEMBER"]).map((r) => <option key={r} value={r}>{r[0] + r.slice(1).toLowerCase()}</option>)}
                    </Select>
                  </td>
                  <td className="text-fg-2">{u.lastLoginAt ? relTime(u.lastLoginAt) : "Never"}</td>
                  <td className="text-right">
                    <Button size="sm" variant="ghost" onClick={() => { setErr(null); setReset(u); }}><KeyRound size={13} /> Reset password</Button>
                    {u.id !== viewer?.userId && <Button size="sm" variant="ghost" aria-label="Delete login" onClick={() => setDel(u)}><Trash2 size={13} /></Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={!!form} onClose={() => setForm(null)} title="Create login"
        footer={<><Button variant="ghost" onClick={() => setForm(null)}>Cancel</Button><Button variant="primary" loading={busy} disabled={!form?.email || (form?.password.length ?? 0) < 8} onClick={create}><Plus size={14} /> Create</Button></>}>
        {form && (
          <div className="grid gap-3">
            <Field label="Name"><Input autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="Email"><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="off" /></Field>
            <Field label="Password" hint="At least 8 characters. They can't change it themselves yet — reset it here anytime."><Input type="text" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="off" /></Field>
            <Field label="Role" hint={ROLE_INFO[form.role as keyof typeof ROLE_INFO]}>
              <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                {(viewer?.role === "OWNER" ? ["MEMBER", "ADMIN", "OWNER"] : ["MEMBER", "ADMIN"]).map((r) => <option key={r} value={r}>{r[0] + r.slice(1).toLowerCase()}</option>)}
              </Select>
            </Field>
            {err && <p className="text-[13px] text-[#FF453A]">{err}</p>}
          </div>
        )}
      </Modal>
      <Modal open={!!reset} onClose={() => setReset(null)} title={`Reset password for ${reset?.name || reset?.email}`}
        footer={<><Button variant="ghost" onClick={() => setReset(null)}>Cancel</Button><Button variant="primary" loading={busy} disabled={newPw.length < 8} onClick={doReset}>Set password</Button></>}>
        <Input type="text" autoFocus value={newPw} onChange={(e) => setNewPw(e.target.value)} placeholder="New password (8+ characters)" autoComplete="off" />
        <p className="mt-2 text-[12px] text-fg-2">They'll be signed out on all devices.</p>
        {err && <p className="mt-2 text-[13px] text-[#FF453A]">{err}</p>}
      </Modal>
      <Confirm open={!!del} onClose={() => setDel(null)} title="Delete login?" message={`${del?.email} won't be able to sign in anymore.`}
        onConfirm={async () => { await api(`/auth/users/${del!.id}`, { method: "DELETE" }); setDel(null); reload(); }} />
    </Card>
  );
}

function SuperPassword() {
  const [f, setF] = useState({ current: "", password: "", repeat: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function save() {
    if (f.password !== f.repeat) return setMsg({ ok: false, text: "New passwords don't match" });
    setBusy(true); setMsg(null);
    try { await api("/auth/super-password", { method: "PUT", body: { current: f.current, password: f.password } }); setF({ current: "", password: "", repeat: "" }); setMsg({ ok: true, text: "Super Admin password changed. Other Super Admin sessions were signed out." }); }
    catch (e) { setMsg({ ok: false, text: (e as Error).message }); } finally { setBusy(false); }
  }
  return (
    <Card title="Super Admin password">
      <p className="mb-4 text-[13px] text-fg-2">Used by the “Super Admin Access” button on the sign-in screen for full owner access.</p>
      <div className="grid gap-3 md:grid-cols-3">
        <Field label="Current password"><Input type="password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} autoComplete="current-password" /></Field>
        <Field label="New password"><Input type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete="new-password" /></Field>
        <Field label="Repeat new password"><Input type="password" value={f.repeat} onChange={(e) => setF({ ...f, repeat: e.target.value })} autoComplete="new-password" /></Field>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <Button size="sm" variant="primary" loading={busy} disabled={!f.current || f.password.length < 8} onClick={save}>Change password</Button>
        {msg && <span className={`text-[13px] ${msg.ok ? "text-[#30D158]" : "text-[#FF453A]"}`}>{msg.text}</span>}
      </div>
    </Card>
  );
}
