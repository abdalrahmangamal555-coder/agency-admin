import { useState, type FormEvent } from "react";
import { KeyRound, ShieldCheck } from "lucide-react";
import { Background } from "./Background";
import { Button, Field, Input, Modal } from "./ui";
import { api } from "../lib/api";

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-full items-center justify-center p-6">
      <Background />
      <div className="glass page-in relative w-full max-w-sm rounded-modal bg-surface/70 p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="grid size-10 place-items-center rounded-[12px] bg-gradient-to-br from-[#0A84FF] to-[#BF5AF2] text-[17px] font-bold text-white">A</div>
          <div><div className="text-[17px] font-semibold">Agency Admin</div><div className="text-[13px] text-fg-2">Internal dashboard</div></div>
        </div>
        {children}
      </div>
    </div>
  );
}

/** First run: nothing is accessible until the owner picks the Super Admin password. */
export function SetupScreen({ onDone }: { onDone: () => void }) {
  const [pw, setPw] = useState(""), [pw2, setPw2] = useState("");
  const [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pw !== pw2) return setErr("Passwords don't match");
    setBusy(true); setErr(null);
    try { await api("/auth/setup", { body: { password: pw } }); onDone(); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <Shell>
      <h1 className="text-[22px]">Secure your dashboard</h1>
      <p className="mb-5 mt-1 text-[14px] text-fg-2">Choose the Super Admin password. It gives full owner access and can be changed later in Settings → Team access.</p>
      <form onSubmit={submit} className="grid gap-3">
        <Field label="Super Admin password"><Input type="password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></Field>
        <Field label="Repeat password"><Input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" /></Field>
        {err && <p className="text-[13px] text-[#FF453A]">{err}</p>}
        <Button variant="primary" type="submit" loading={busy} disabled={pw.length < 8} className="mt-1 h-10"><ShieldCheck size={15} /> Set password and continue</Button>
        <p className="text-[12px] text-fg-2">At least 8 characters.</p>
      </form>
    </Shell>
  );
}

export function LoginScreen({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState(""), [pw, setPw] = useState("");
  const [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const [superOpen, setSuperOpen] = useState(false), [superPw, setSuperPw] = useState(""), [superErr, setSuperErr] = useState<string | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try { await api("/auth/login", { body: { email, password: pw } }); onDone(); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  async function superLogin(e?: FormEvent) {
    e?.preventDefault();
    setBusy(true); setSuperErr(null);
    try { await api("/auth/super", { body: { password: superPw } }); onDone(); }
    catch (e) { setSuperErr((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <Shell>
      <h1 className="text-[22px]">Sign in</h1>
      <p className="mb-5 mt-1 text-[14px] text-fg-2">Use the login your admin created for you.</p>
      <form onSubmit={submit} className="grid gap-3">
        <Field label="Email"><Input type="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" /></Field>
        <Field label="Password"><Input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" /></Field>
        {err && <p className="text-[13px] text-[#FF453A]">{err}</p>}
        <Button variant="primary" type="submit" loading={busy && !superOpen} disabled={!email || !pw} className="mt-1 h-10">Sign in</Button>
      </form>
      <div className="my-5 flex items-center gap-3 text-[12px] text-fg-2"><span className="h-px flex-1 bg-[var(--border)]" />or<span className="h-px flex-1 bg-[var(--border)]" /></div>
      <Button className="h-10 w-full" onClick={() => setSuperOpen(true)}><KeyRound size={15} /> Super Admin Access</Button>
      <Modal open={superOpen} onClose={() => setSuperOpen(false)} title="Super Admin Access"
        footer={<><Button variant="ghost" onClick={() => setSuperOpen(false)}>Cancel</Button><Button variant="primary" loading={busy} disabled={!superPw} onClick={() => superLogin()}>Unlock</Button></>}>
        <form onSubmit={superLogin}>
          <p className="mb-3 text-[14px] text-fg-2">Enter the Super Admin password for full owner access.</p>
          <Input type="password" autoFocus value={superPw} onChange={(e) => setSuperPw(e.target.value)} autoComplete="current-password" />
          {superErr && <p className="mt-2 text-[13px] text-[#FF453A]">{superErr}</p>}
        </form>
      </Modal>
    </Shell>
  );
}
