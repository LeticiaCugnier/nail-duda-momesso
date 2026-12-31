import { useMemo, useState } from "react";
import { ArrowRight, CalendarDays, Check, Clock3, LogOut, Sparkles, X } from "lucide-react";
import { Link, useLocation } from "wouter";
import { SiteShell } from "@/components/SiteShell";
import { trpc } from "@/lib/trpc";
import { addDays, brtRange, formatDateTime, localDateTimeToIso, todayAtStudio } from "@/lib/format";
import { toast } from "sonner";

function dayRange(day: string) { return { start: brtRange(day), end: brtRange(addDays(day, 1)) }; }
function statusLabel(status: string) { return status === "confirmed" ? "Confirmado" : status === "cancelled" ? "Cancelado" : "Aguardando confirmação"; }

export default function Account() {
  const [, setLocation] = useLocation();
  const utils = trpc.useUtils();
  const { data: client, isLoading: clientLoading } = trpc.clientAuth.me.useQuery();
  const { data: appointments, isLoading, error } = trpc.studio.mine.useQuery(undefined, { enabled: Boolean(client?.profileComplete) });
  const [rescheduleId, setRescheduleId] = useState<number | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState(todayAtStudio());
  const [rescheduleTime, setRescheduleTime] = useState("");
  const appointment = appointments?.find(item => item.id === rescheduleId);
  const serviceIds = useMemo(() => {
    if (!appointment) return ["manicure-tradicional"];
    try { const parsed = JSON.parse(appointment.serviceIdsJson); return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : ["manicure-tradicional"]; }
    catch { return ["manicure-tradicional"]; }
  }, [appointment?.id, appointment?.serviceIdsJson]);
  const slots = trpc.studio.availableSlots.useQuery({ date: rescheduleDate, serviceIds }, { enabled: Boolean(rescheduleId) });
  const cancel = trpc.studio.cancelMine.useMutation({ onSuccess: async () => { await utils.studio.mine.invalidate(); toast.success("Agendamento cancelado."); }, onError: error => toast.error(error.message) });
  const move = trpc.studio.rescheduleMine.useMutation({ onSuccess: async () => { setRescheduleId(null); await utils.studio.mine.invalidate(); toast.success("Pedido de remarcação registrado."); }, onError: error => toast.error(error.message) });
  const { mutate: logout } = trpc.clientAuth.logout.useMutation({ onSuccess: async () => { await utils.clientAuth.me.invalidate(); setLocation("/"); } });

  if (clientLoading) return <SiteShell compact><main className="account-page"><div className="loading-line">Carregando sua conta…</div></main></SiteShell>;
  if (!client) return <SiteShell compact><main className="account-page"><section className="account-empty"><Sparkles /><h1>Seu espaço de <em>cuidado.</em></h1><p>Entre para acompanhar seus agendamentos e reservar um novo horário.</p><Link className="button button-ink" href="/entrar">Entrar ou criar conta <ArrowRight size={16} /></Link></section></main></SiteShell>;
  if (!client.profileComplete) return <SiteShell compact><main className="account-page"><section className="account-empty"><h1>Falta completar seu <em>cadastro.</em></h1><p>Nome, CPF, WhatsApp e e-mail são necessários para confirmar o atendimento.</p><Link className="button button-ink" href="/entrar">Completar cadastro <ArrowRight size={16} /></Link></section></main></SiteShell>;

  return <SiteShell compact><main className="account-page section-wrap"><div className="account-header"><div><p className="eyebrow"><span className="eyebrow-rule" /> ÁREA DA CLIENTE</p><h1>Olá, <em>{client.name?.split(" ")[0] || "que bom ter você"}.</em></h1><p>Aqui você acompanha e organiza seus próximos momentos de cuidado.</p></div><div className="account-header-actions"><button className="text-button" onClick={() => logout()}><LogOut size={15} /> Sair</button><Link className="button button-ink" href="/agendar">Novo agendamento <ArrowRight size={16} /></Link></div></div>
    <div className="account-content"><section className="account-appointments"><div className="account-section-heading"><div><span className="eyebrow">SUA AGENDA</span><h2>Meus agendamentos</h2></div><span className="appointment-count">{appointments?.filter(item => item.status !== "cancelled").length ?? 0} ativos</span></div>
      {isLoading ? <div className="loading-line">Carregando agenda…</div> : error ? <div className="error-box">Não foi possível carregar seus agendamentos. {error.message}</div> : !appointments?.length ? <div className="account-empty compact-empty"><CalendarDays /><h3>Sua agenda começa aqui.</h3><p>Quando fizer um agendamento, ele aparecerá nesta área.</p><Link className="text-link" href="/agendar">Encontrar um horário <ArrowRight size={15} /></Link></div> : <div className="appointment-list">{appointments.map(item => <article className={`appointment-card ${item.status === "cancelled" ? "is-cancelled" : ""}`} key={item.id}><div className="appointment-date"><span>{new Intl.DateTimeFormat("pt-BR", { day: "2-digit", timeZone: "America/Sao_Paulo" }).format(item.startsAt)}</span><small>{new Intl.DateTimeFormat("pt-BR", { month: "short", timeZone: "America/Sao_Paulo" }).format(item.startsAt).replace(".", "")}</small></div><div className="appointment-info"><div className="appointment-title"><h3>{item.serviceNames}</h3><span className={`status-pill ${item.status}`}>{statusLabel(item.status)}</span></div><p><CalendarDays size={14} /> {formatDateTime(item.startsAt)} <span>·</span> {item.durationMinutes} min</p><strong>R$ {(item.priceCents / 100).toFixed(2).replace(".", ",")}</strong>{item.note && <small className="appointment-note">Sua observação: {item.note}</small>}{item.status !== "cancelled" && item.startsAt.getTime() > Date.now() && <div className="appointment-actions"><button onClick={() => { setRescheduleId(item.id); setRescheduleDate(todayAtStudio()); setRescheduleTime(""); }}><CalendarDays size={14} /> Remarcar</button><button className="cancel-action" onClick={() => { if (window.confirm("Deseja cancelar este agendamento?")) cancel.mutate({ id: item.id }); }} disabled={cancel.isPending}><X size={14} /> Cancelar</button></div>}</div></article>)}</div>}
    </section>
    <aside className="account-aside"><div className="account-aside-icon"><Sparkles size={18} /></div><h3>Um lembrete gentil</h3><p>Se precisar alterar seus planos, faça a mudança por aqui. A agenda atualiza sua disponibilidade e avisa o estúdio.</p><div className="account-privacy"><Check size={14} /> Seus dados são privados; somente a administração do ateliê pode acessar o cadastro completo.</div><Link className="text-link" href="/agendar">Marcar outro cuidado <ArrowRight size={15} /></Link></aside></div>
    </main>
    {rescheduleId && <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Remarcar atendimento" onClick={event => { if (event.target === event.currentTarget) setRescheduleId(null); }}><div className="reschedule-modal"><button className="modal-close" onClick={() => setRescheduleId(null)} aria-label="Fechar"><X size={19} /></button><p className="eyebrow"><span className="eyebrow-rule" /> ALTERAR HORÁRIO</p><h2>Encontre outro <em>momento.</em></h2><p className="modal-description">{appointment?.serviceNames}</p><label className="form-label">Nova data<input type="date" min={todayAtStudio()} value={rescheduleDate} onChange={event => { setRescheduleDate(event.target.value); setRescheduleTime(""); }} /></label><div className="slots-area"><div className="slots-heading"><span><Clock3 size={15} /> Opções livres</span></div>{slots.isLoading ? <div className="loading-line">Buscando…</div> : slots.data?.slots.length ? <div className="time-grid">{slots.data.slots.map(slot => <button key={slot} className={slot === rescheduleTime ? "time-slot chosen" : "time-slot"} onClick={() => setRescheduleTime(slot)}>{slot}</button>)}</div> : <div className="empty-slots"><p>Sem horários disponíveis para este dia.</p></div>}</div><button className="button button-ink modal-submit" disabled={!rescheduleTime || move.isPending} onClick={() => move.mutate({ id: rescheduleId, date: rescheduleDate, time: rescheduleTime })}>{move.isPending ? "Atualizando…" : "Solicitar remarcação"}<ArrowRight size={15} /></button><small className="auth-hint">O estúdio receberá o aviso e reconfirmará o novo horário.</small></div></div>}
  </SiteShell>;
}
