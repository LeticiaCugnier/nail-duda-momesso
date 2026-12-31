import { useState } from "react";
import { ArrowDown, ArrowRight, ArrowUpRight, CalendarDays, Check, Clock3, Heart, Play, Sparkles, X } from "lucide-react";
import { Link } from "wouter";
import { SiteShell } from "@/components/SiteShell";
import { trpc } from "@/lib/trpc";
import { formatMoney } from "@/lib/format";
import { DEFAULT_SERVICES, DEFAULT_SETTINGS, WEEK_DAYS } from "@shared/catalog";

const gallery = [
  { src: "/manus-storage/async-images/IebwxaT8oCI0WhBtCXLMIp/image-2.webp", title: "Francesinha suave", tag: "Esmaltação em gel" },
  { src: "/manus-storage/async-images/IebwxaT8oCI0WhBtCXLMIp/image-3.webp", title: "Detalhes que florescem", tag: "Nail art" },
  { src: "/manus-storage/async-images/IebwxaT8oCI0WhBtCXLMIp/image-4.webp", title: "Ritual para os pés", tag: "Pedicure" },
];

function videoEmbed(raw: string) {
  try {
    const url = new URL(raw);
    if (url.hostname.includes("youtube.com")) {
      const id = url.searchParams.get("v");
      return id ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` : null;
    }
    if (url.hostname === "youtu.be") return `https://www.youtube-nocookie.com/embed/${url.pathname.slice(1)}`;
    if (url.hostname.includes("vimeo.com")) return `https://player.vimeo.com/video/${url.pathname.split("/").filter(Boolean).pop()}`;
    return null;
  } catch { return null; }
}

export default function Home() {
  const { data, isLoading } = trpc.studio.publicInfo.useQuery();
  const settings = data?.settings ?? DEFAULT_SETTINGS;
  const serviceItems = data?.services ?? DEFAULT_SERVICES;
  const hands = serviceItems.filter(item => item.category === "hands" && item.active);
  const feet = serviceItems.filter(item => item.category === "feet" && item.active);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const videos = settings.videos.map(videoEmbed).filter((item): item is string => Boolean(item));
  return <SiteShell>
    <main>
      <section className="hero section-wrap">
        <div className="hero-copy">
          <p className="eyebrow"><span className="eyebrow-rule" /> NAIL DESIGN COM ACOLHIMENTO</p>
          <h1>Seu momento.<br /><em>Seu melhor detalhe.</em></h1>
          <p className="hero-description">Cuidado atento para mãos e pés, com beleza delicada e um espaço pensado para você desacelerar.</p>
          <div className="hero-actions"><Link className="button button-ink" href="/agendar">Escolher meu horário <ArrowUpRight size={17} /></Link><a className="text-link" href="#servicos">Conhecer serviços <ArrowDown size={15} /></a></div>
          <div className="hero-signature"><span className="signature-mark">a.</span><span>Um atendimento por vez.<br /><strong>Todo o cuidado para você.</strong></span></div>
        </div>
        <div className="hero-visual">
          <img src="/manus-storage/async-images/IebwxaT8oCI0WhBtCXLMIp/image-1.webp" alt="Imagem demonstrativa de manicure em tons suaves" />
          <div className="hero-image-caption"><span>BELEZA EM SEU TEMPO</span><span>01 — 03</span></div>
          <div className="hero-stamp"><span>feito com</span><Heart size={18} fill="currentColor" strokeWidth={1.2} /><span>cuidado</span></div>
        </div>
        <div className="hero-side-note">ESTÉTICA · BEM-ESTAR · DETALHE</div>
      </section>

      {data?.settings.demoValues && <div className="demo-banner section-wrap"><Sparkles size={16} /> Conteúdo demonstrativo: personalize nome, fotos, preços, expediente e regras antes de divulgar o estúdio.</div>}

      <section className="intro-band" id="sobre"><div className="section-wrap intro-grid"><div className="section-index">01 <span>—</span> SOBRE O ATELIÊ</div><div><h2>Um cuidado que começa <em>nos detalhes.</em></h2><p>{settings.about}</p><div className="designer-line"><span className="designer-avatar">{settings.designerName.slice(0, 1).toUpperCase()}</span><span><strong>{settings.designerName}</strong><small>Nail designer · atendimento com hora marcada</small></span></div></div><div className="intro-mark"><span>feito à mão</span><svg viewBox="0 0 100 100"><path d="M51 8c12 15 28 28 28 48a28 28 0 1 1-56 0C23 36 39 23 51 8Z"/><path d="M41 57c2 7 7 10 13 10"/></svg></div></div></section>

      <section className="services-section section-wrap" id="servicos"><div className="section-heading"><div><p className="eyebrow"><span className="eyebrow-rule" /> AGENDA DE CUIDADOS</p><h2>Escolha seu <em>ritual.</em></h2></div><p>Serviços com tempo reservado para um acabamento cuidadoso, do primeiro detalhe ao último.</p></div>
        {data?.demoPrices && <p className="inline-note"><Sparkles size={14} /> Valores e durações ilustrativos. A responsável deve confirmar e ajustar no painel.</p>}
        <div className="service-columns">
          {[{ title: "Mãos", items: hands, number: "01", word: "hands" }, { title: "Pés", items: feet, number: "02", word: "feet" }].map(group => <div className="service-group" key={group.word}>
            <div className="service-group-title"><span>{group.number}</span><h3>{group.title}</h3><span className="service-line" /></div>
            {group.items.map(item => <div className="service-row" key={item.id}><div><h4>{item.name}</h4><p>{item.description}</p><span className="service-duration"><Clock3 size={13} /> {item.durationMinutes} min</span></div><strong>{formatMoney(item.priceCents)}</strong></div>)}
          </div>)}
        </div>
        <div className="services-footer"><span>Quer combinar mãos e pés? Selecione mais de um serviço ao agendar.</span><Link className="text-link" href="/agendar">Ver horários disponíveis <ArrowRight size={15} /></Link></div>
      </section>

      <section className="gallery-section" id="galeria"><div className="section-wrap"><div className="section-heading gallery-heading"><div><p className="eyebrow"><span className="eyebrow-rule" /> INSPIRAÇÃO & ACABAMENTO</p><h2>Detalhes que <em>encantam.</em></h2></div><p>Uma seleção visual demonstrativa. As fotos reais da profissional podem ser adicionadas para transformar esta galeria em portfólio.</p></div>
        <div className="gallery-grid">{gallery.map((item, index) => <button className={`gallery-card gallery-card-${index + 1}`} key={item.src} onClick={() => setLightbox(item.src)} aria-label={`Ampliar imagem: ${item.title}`}><img src={item.src} alt={`Imagem demonstrativa de nail design: ${item.title}`} loading="lazy" /><span className="gallery-open"><ArrowUpRight size={19} /></span><span className="gallery-card-meta"><small>{item.tag}</small><strong>{item.title}</strong></span></button>)}</div>
        <p className="photo-disclaimer">Imagens ilustrativas, não atribuídas à designer. Substitua-as por trabalhos autorais antes da publicação.</p>
      </div></section>

      <section className="video-section section-wrap" id="videos"><div className="video-copy"><p className="eyebrow"><span className="eyebrow-rule" /> POR DENTRO DO ATELIÊ</p><h2>Um espaço para<br /><em>respirar e se cuidar.</em></h2><p>Conheça o ambiente, os processos e os pequenos cuidados que fazem parte de cada atendimento.</p><Link className="text-link" href="/agendar">Reserve seu momento <ArrowRight size={15} /></Link></div>
        <div className="video-content">{videos.length ? <div className="video-grid">{videos.map((src, index) => <div className="video-frame" key={src}><iframe src={src} title={`Vídeo demonstrativo ${index + 1}`} loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen /></div>)}</div> : <div className="video-placeholder"><div className="video-placeholder-image"><img src="/manus-storage/async-images/IebwxaT8oCI0WhBtCXLMIp/image-1.webp" alt="" loading="lazy" /><span className="play-button"><Play size={20} fill="currentColor" /></span></div><div className="video-placeholder-copy"><span>EM BREVE</span><strong>Vídeos do espaço e dos procedimentos</strong><small>Adicione links de YouTube ou Vimeo no painel administrativo.</small></div></div>}</div>
      </section>

      <section className="hours-section" id="horarios"><div className="section-wrap hours-grid"><div className="hours-copy"><p className="eyebrow"><span className="eyebrow-rule" /> ORGANIZE SEU TEMPO</p><h2>Seu horário,<br /><em>com calma.</em></h2><p>Atendimento reservado para que cada etapa seja feita com atenção.</p><div className="address-chip"><CalendarDays size={16} /><span>{settings.address}</span></div><Link className="button button-cream" href="/agendar">Agendar atendimento <ArrowUpRight size={16} /></Link></div>
        <div className="hours-card"><div className="hours-card-top"><span>HORÁRIOS DE ATENDIMENTO</span><Clock3 size={17} /></div>{settings.hours.map(day => <div className="hours-row" key={day.day}><span>{WEEK_DAYS[day.day]}</span><strong>{day.closed ? "Fechado" : `${day.open} — ${day.close}`}</strong></div>)}</div>
      </div></section>

      <section className="policy-section section-wrap"><div className="policy-title"><p className="eyebrow"><span className="eyebrow-rule" /> COMBINADOS IMPORTANTES</p><h2>Cuidado com <em>transparência.</em></h2><p>As regras abaixo são demonstrativas e podem ser editadas pela responsável antes da divulgação.</p></div><div className="policy-cards">{[{ title: "Confirmação", text: settings.signalRule, icon: <Check /> }, { title: "Cancelamento", text: settings.refundRule, icon: <Heart /> }, { title: "Pontualidade", text: settings.lateRule, icon: <Clock3 /> }].map(card => <div className="policy-card" key={card.title}><span className="policy-icon">{card.icon}</span><h3>{card.title}</h3><p>{card.text}</p></div>)}<div className="pix-note"><span>PIX</span><div><strong>Pagamento facilitado</strong><p>{settings.pixKey}</p></div></div></div></section>

      <section className="closing-cta"><div className="section-wrap closing-content"><Sparkles size={18} /><p>Seu próximo momento de cuidado está a um toque.</p><Link className="button button-cream" href="/agendar">Encontrar meu horário <ArrowUpRight size={16} /></Link></div></section>
    </main>
    {lightbox && <div className="lightbox" role="dialog" aria-modal="true" aria-label="Imagem ampliada" onClick={() => setLightbox(null)}><button className="lightbox-close" onClick={() => setLightbox(null)} aria-label="Fechar"><X /></button><img src={lightbox} alt="Imagem demonstrativa ampliada" onClick={event => event.stopPropagation()} /></div>}
  </SiteShell>;
}
