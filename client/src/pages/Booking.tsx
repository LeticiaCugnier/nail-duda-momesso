import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, CalendarDays, Check, Clock3, Footprints, Hand, LockKeyhole, Sparkles } from "lucide-react";
import { Link, useLocation } from "wouter";
import { SiteShell } from "@/components/SiteShell";
import { trpc } from "@/lib/trpc";
import { formatMoney, todayAtStudio } from "@/lib/format";
import { DEFAULT_SERVICES } from "@shared/catalog";
import { toast } from "sonner";

export default function Booking() {
  const [, setLocation] = useLocation();
  const { data: client, isLoading: clientLoading } = trpc.clientAuth.me.useQuery();
  const { data: studio } = trpc.studio.publicInfo.useQuery();
  const services = studio?.services ?? DEFAULT_SERVICES;
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    try { return JSON.parse(sessionStorage.getItem("nail_booking_selection") ?? "[]"); } catch { return []; }
  });
  const [date, setDate] = useState(todayAtStudio());
  const [time, setTime] = useState("");
  const [note, setNote] = useState("");
  const [step, setStep] = useState<1 | 2>(1);
  const selected = useMemo(() => services.filter(item => selectedIds.includes(item.id)), [services, selectedIds]);
  const total = selected.reduce((sum, item) => sum + item.priceCents, 0);
  const duration = selected.reduce((sum, item) => sum + item.durationMinutes, 0);
  const slots = trpc.studio.availableSlots.useQuery({ date, serviceIds: selectedIds }, { enabled: Boolean(date && selectedIds.length) });
  const book = trpc.studio.book.useMutation({
    onSuccess: result => { toast.success(result.message); sessionStorage.removeItem("nail_booking_selection"); setLocation("/minha-conta"); },
    onError: error => toast.error(error.message),
  });
  const grouped = [
    { category: "hands" as const, title: "Serviços para mãos", icon: <Hand size={18} /> },
    { category: "feet" as const, title: "Serviços para pés", icon: <Footprints size={18} /> },
  ];
  function toggle(id: string) {
    setSelectedIds(current => {
      const next = current.includes(id) ? current.filter(item => item !== id) : [...current, id];
      sessionStorage.setItem("nail_booking_selection", JSON.stringify(next));
      return next;
    });
    setTime("");
  }
  function continueToSchedule() {
    if (!selectedIds.length) { toast.error("Escolha pelo menos um serviço."); return; }
    setStep(2);
  }
  function confirm() {
    if (!client) { sessionStorage.setItem("nail_booking_selection", JSON.stringify(selectedIds)); setLocation("/entrar?next=agendar"); return; }
    if (!client.profileComplete) { sessionStorage.setItem("nail_booking_selection", JSON.stringify(selectedIds)); setLocation("/entrar?next=agendar"); return; }
    if (!time) { toast.error("Escolha um horário disponível."); return; }
    book.mutate({ serviceIds: selectedIds, date, time, note: note.trim() || undefined });
  }
  return <SiteShell compact>
    <main className="booking-page">
      <section className="booking-intro"><div className="booking-intro-inner"><Link href="/" className="back-link"><ArrowLeft size={15} /> Voltar ao ateliê</Link><p className="eyebrow"><span className="eyebrow-rule" /> UM HORÁRIO RESERVADO PARA VOCÊ</p><h1>Agende seu <em>momento.</em></h1><p>Escolha o cuidado, encontre um horário e deixe o restante com a gente.</p><div className="booking-stepper"><span className={step === 1 ? "active" : "done"}><i>{step === 1 ? "01" : <Check size={14} />}</i><small>Serviços</small></span><b /><span className={step === 2 ? "active" : ""}><i>02</i><small>Data & horário</small></span><b /><span><i>03</i><small>Confirmação</small></span></div></div></section>
      <div className="section-wrap booking-layout">
        <section className="booking-main">
          {step === 1 ? <>
            <div className="booking-section-heading"><span className="step-count">01</span><div><h2>O que vamos cuidar?</h2><p>Você pode combinar serviços para mãos e pés.</p></div></div>
            {grouped.map(group => <div className="booking-service-group" key={group.category}><div className="booking-group-heading">{group.icon}<h3>{group.title}</h3></div>{services.filter(item => item.category === group.category && item.active).map(item => <button className={`booking-service ${selectedIds.includes(item.id) ? "selected" : ""}`} key={item.id} onClick={() => toggle(item.id)}><span className="service-check">{selectedIds.includes(item.id) && <Check size={15} />}</span><span className="booking-service-copy"><strong>{item.name}</strong><small>{item.description}</small><span><Clock3 size={13} /> {item.durationMinutes} min</span></span><b>{formatMoney(item.priceCents)}</b></button>)}</div>)}
            <button className="button button-ink booking-next" disabled={!selectedIds.length} onClick={continueToSchedule}>Escolher data e horário <ArrowRight size={16} /></button>
          </> : <>
            <button className="back-link inline-back" onClick={() => setStep(1)}><ArrowLeft size={15} /> Alterar serviços</button>
            <div className="booking-section-heading"><span className="step-count">02</span><div><h2>Quando fica melhor?</h2><p>Os horários exibidos refletem a duração dos serviços e a agenda atual.</p></div></div>
            <label className="form-label">Data do atendimento<input type="date" value={date} min={todayAtStudio()} onChange={event => { setDate(event.target.value); setTime(""); }} /></label>
            <div className="slots-area"><div className="slots-heading"><span><Clock3 size={16} /> Horários disponíveis</span>{slots.data && <small>{slots.data.durationMinutes} min · {slots.data.slots.length} opções</small>}</div>
              {slots.isLoading ? <div className="loading-line">Buscando horários livres…</div> : slots.data?.slots.length ? <div className="time-grid">{slots.data.slots.map(slot => <button className={time === slot ? "time-slot chosen" : "time-slot"} key={slot} onClick={() => setTime(slot)}>{slot}</button>)}</div> : <div className="empty-slots"><CalendarDays size={20} /><p>Não há horários livres nesta data.</p><small>Escolha outro dia ou altere os serviços.</small></div>}
            </div>
            <label className="form-label">Observação para o estúdio <span className="optional">opcional</span><textarea value={note} onChange={event => setNote(event.target.value)} maxLength={500} placeholder="Algum detalhe que queira compartilhar?" rows={3} /></label>
            {clientLoading ? <div className="loading-line">Verificando sua sessão…</div> : !client?.profileComplete && <div className="login-notice"><LockKeyhole size={17} /><span><strong>Cadastro necessário</strong><small>Para confirmar, entre ou crie sua conta com nome, CPF, telefone e e-mail.</small></span></div>}
            <button className="button button-ink booking-next" disabled={!time || book.isPending || slots.isLoading} onClick={confirm}>{book.isPending ? "Registrando…" : client?.profileComplete ? "Solicitar agendamento" : "Entrar e continuar"}<ArrowRight size={16} /></button>
          </>}
        </section>
        <aside className="booking-summary"><div className="summary-top"><span>SEU ATENDIMENTO</span><Sparkles size={17} /></div>{selected.length ? selected.map(item => <div className="summary-item" key={item.id}><span>{item.name}<small>{item.durationMinutes} min</small></span><b>{formatMoney(item.priceCents)}</b></div>) : <p className="summary-empty">Selecione serviços para ver o resumo.</p>}<div className="summary-total"><span>Tempo estimado</span><strong>{duration ? `${duration} min` : "—"}</strong></div><div className="summary-total total-price"><span>Valor demonstrativo</span><strong>{formatMoney(total)}</strong></div>{studio?.demoPrices && <p className="summary-disclaimer">Valores demonstrativos, ainda precisam ser confirmados pelo estúdio.</p>}<div className="summary-note"><LockKeyhole size={14} /><span>Seus dados são protegidos e só ficam visíveis à administração.</span></div></aside>
      </div>
    </main>
  </SiteShell>;
}
