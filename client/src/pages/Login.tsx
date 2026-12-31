import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, KeyRound, LockKeyhole, Sparkles } from "lucide-react";
import { Link, useLocation } from "wouter";
import { SiteShell } from "@/components/SiteShell";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";

type LoginMode = "phone" | "google";
type GoogleIdentityWindow = Window & { google?: { accounts: { id: { initialize(options: { client_id: string; callback: (response: { credential: string }) => void }): void; renderButton(element: HTMLElement, options: Record<string, string | number | boolean>): void; }; }; } };

function normalizePhone(input: string) {
  const digits = input.replace(/\D/g, "");
  if (input.trim().startsWith("+")) return `+${digits}`;
  if (digits.startsWith("55")) return `+${digits}`;
  return `+55${digits.replace(/^0+/, "")}`;
}

export default function Login() {
  const [, setLocation] = useLocation();
  const googleContainer = useRef<HTMLDivElement>(null);
  const utils = trpc.useUtils();
  const { data: client, isLoading: clientLoading } = trpc.clientAuth.me.useQuery();
  const { data: readiness } = trpc.clientAuth.readiness.useQuery();
  const [mode, setMode] = useState<LoginMode>("phone");
  const [phone, setPhone] = useState("+55 ");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [profile, setProfile] = useState({ name: "", cpf: "", phone: "", email: "" });
  const params = new URLSearchParams(window.location.search);
  const next = params.get("next") === "agendar" ? "/agendar" : "/minha-conta";

  const googleLogin = trpc.clientAuth.googleLogin.useMutation({ onSuccess: async () => { await utils.clientAuth.me.invalidate(); toast.success("Conta Google validada."); } });
  const requestOtp = trpc.clientAuth.requestPhoneOtp.useMutation({ onSuccess: result => { setCodeSent(true); toast.success(result.message); }, onError: error => toast.error(error.message) });
  const verifyOtp = trpc.clientAuth.verifyPhoneOtp.useMutation({ onSuccess: async () => { await utils.clientAuth.me.invalidate(); toast.success("Telefone confirmado."); }, onError: error => toast.error(error.message) });
  const completeProfile = trpc.clientAuth.completeProfile.useMutation({ onSuccess: async () => { await utils.clientAuth.me.invalidate(); toast.success("Cadastro salvo."); setLocation(next); }, onError: error => toast.error(error.message) });

  useEffect(() => {
    const clientId = window.__MANUS_CONFIG__?.googleClientId;
    if (mode !== "google" || !readiness?.google || !clientId || !googleContainer.current) return;
    let tries = 0;
    const render = () => {
      if (!googleContainer.current) return;
      const identity = (window as unknown as GoogleIdentityWindow).google;
      if (!identity?.accounts.id) {
        tries += 1;
        if (tries < 30) window.setTimeout(render, 200);
        return;
      }
      if (!window.__nailGoogleInitialized) {
        identity.accounts.id.initialize({ client_id: clientId, callback: response => googleLogin.mutate({ credential: response.credential }) });
        window.__nailGoogleInitialized = true;
      }
      googleContainer.current.replaceChildren();
      identity.accounts.id.renderButton(googleContainer.current, { type: "standard", theme: "outline", size: "large", shape: "pill", text: "continue_with", width: Math.min(340, googleContainer.current.clientWidth) });
    };
    render();
  }, [mode, readiness?.google]);

  useEffect(() => {
    if (!client) return;
    setProfile({ name: client.name ?? "", cpf: "", phone: client.phone ?? "", email: client.email ?? "" });
    if (client.profileComplete) setLocation(next);
  }, [client?.id, client?.profileComplete]);

  function sendCode() {
    const formatted = normalizePhone(phone);
    if (!/^\+[1-9]\d{7,14}$/.test(formatted)) { toast.error("Informe um número válido com código do país."); return; }
    setPhone(formatted);
    requestOtp.mutate({ phone: formatted });
  }
  function confirmCode() { verifyOtp.mutate({ phone: normalizePhone(phone), code }); }

  return <SiteShell compact>
    <main className="auth-page"><div className="auth-decor"><span className="auth-orbit orbit-one" /><span className="auth-orbit orbit-two" /><div className="auth-decor-copy"><Sparkles size={19} /><p>Um cuidado pensado<br /><em>para você.</em></p><small>Entre para acompanhar seus horários e reservar seu próximo momento.</small></div><span className="auth-decor-bottom">NAIL DUDA MOMESSO · CUIDADO EM CADA DETALHE</span></div>
      <section className="auth-panel"><Link href="/" className="back-link"><ArrowLeft size={15} /> Voltar ao ateliê</Link><div className="auth-panel-content">
        {clientLoading ? <div className="loading-line">Verificando seu acesso…</div> : client && !client.profileComplete ? <>
          <span className="auth-step"><Check size={14} /> ACESSO CONFIRMADO</span><h1>Complete seu <em>cadastro.</em></h1><p>Precisamos destes dados para organizar seu atendimento.</p>
          <form className="form-stack" onSubmit={event => { event.preventDefault(); completeProfile.mutate(profile); }}>
            <label className="form-label">Nome completo<input required minLength={3} maxLength={160} value={profile.name} onChange={event => setProfile({ ...profile, name: event.target.value })} autoComplete="name" /></label>
            <label className="form-label">CPF<input required inputMode="numeric" value={profile.cpf} onChange={event => setProfile({ ...profile, cpf: event.target.value })} placeholder="000.000.000-00" autoComplete="off" /></label>
            <label className="form-label">WhatsApp<input required type="tel" value={profile.phone} onChange={event => setProfile({ ...profile, phone: event.target.value })} placeholder="+55 11 99999-9999" autoComplete="tel" /></label>
            <label className="form-label">E-mail<input required type="email" value={profile.email} onChange={event => setProfile({ ...profile, email: event.target.value })} placeholder="voce@email.com" autoComplete="email" /></label>
            <p className="privacy-copy"><LockKeyhole size={14} /> O CPF é criptografado e visível somente à administração do estúdio.</p>
            <button className="button button-ink auth-submit" disabled={completeProfile.isPending}>{completeProfile.isPending ? "Salvando…" : "Salvar cadastro"}<ArrowRight size={16} /></button>
          </form>
        </> : client?.profileComplete ? <div className="auth-success"><span className="success-mark"><Check /></span><h1>Você já está <em>conectada.</em></h1><p>Continue para escolher seu próximo horário.</p><Link className="button button-ink" href={next}>Continuar <ArrowRight size={16} /></Link></div> : <>
          <span className="auth-step">SUA CONTA · AGENDAMENTOS</span><h1>Seu próximo cuidado <em>começa aqui.</em></h1><p>Entre ou crie sua conta para agendar e acompanhar seus atendimentos.</p>
          <div className="auth-tabs"><button className={mode === "phone" ? "active" : ""} onClick={() => setMode("phone")}>Telefone</button><button className={mode === "google" ? "active" : ""} onClick={() => setMode("google")}>Google</button></div>
          {mode === "phone" ? <div className="form-stack"><label className="form-label">Número de WhatsApp<input type="tel" value={phone} onChange={event => setPhone(event.target.value)} placeholder="+55 11 99999-9999" autoComplete="tel" /></label>{codeSent && <label className="form-label">Código de 6 dígitos<input inputMode="numeric" maxLength={6} value={code} onChange={event => setCode(event.target.value.replace(/\D/g, ""))} placeholder="000000" autoComplete="one-time-code" /></label>}{!codeSent ? <button className="button button-ink auth-submit" onClick={sendCode} disabled={!readiness?.phone || requestOtp.isPending}>{requestOtp.isPending ? "Enviando…" : "Enviar código pelo WhatsApp"}<ArrowRight size={16} /></button> : <button className="button button-ink auth-submit" onClick={confirmCode} disabled={!readiness?.phone || verifyOtp.isPending || code.length !== 6}>{verifyOtp.isPending ? "Validando…" : "Confirmar código"}<ArrowRight size={16} /></button>}<small className="auth-hint">{!readiness?.phone ? "Acesso por telefone aguarda a configuração segura do estúdio." : "O código expira em 5 minutos. É necessário um template de autenticação WhatsApp aprovado pelo estúdio."}</small></div> : <div className="google-login">{readiness?.google ? <div ref={googleContainer} className="google-button-slot" /> : <p className="auth-hint">Login Google em configuração pelo estúdio.</p>}{googleLogin.error && <p className="form-error">{googleLogin.error.message}</p>}</div>}
          <div className="auth-privacy"><LockKeyhole size={14} /><span>Cadastro seguro: nome, CPF, WhatsApp e e-mail são solicitados antes da reserva.</span></div>
        </>}
      </div><div className="auth-panel-bottom"><KeyRound size={14} /> Acesso protegido · Nail Duda Momesso</div></section>
    </main>
  </SiteShell>;
}
