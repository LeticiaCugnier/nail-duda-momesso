import { useState } from "react";
import { Link, useLocation } from "wouter";
import { ArrowUpRight, Menu, Sparkles, X } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { DEFAULT_SETTINGS } from "@shared/catalog";

export function SiteShell({ children, compact = false }: { children: React.ReactNode; compact?: boolean }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [location] = useLocation();
  const { data } = trpc.studio.publicInfo.useQuery();
  const settings = data?.settings ?? DEFAULT_SETTINGS;
  const isHome = location === "/";
  const nav = [
    { label: "O ateliê", href: isHome ? "#sobre" : "/#sobre" },
    { label: "Serviços", href: isHome ? "#servicos" : "/#servicos" },
    { label: "Galeria", href: isHome ? "#galeria" : "/#galeria" },
    { label: "Horários", href: isHome ? "#horarios" : "/#horarios" },
  ];
  return <div className="site-shell">
    <div className="top-note"><Sparkles size={13} strokeWidth={1.7} /> Um tempo só seu, um cuidado em cada detalhe</div>
    <header className="site-header">
      <Link href="/" className="brand-lockup" onClick={() => setMenuOpen(false)}>
        <span><strong>{settings.businessName}</strong><small>NAIL DESIGN · BELEZA COM INTENÇÃO</small></span>
      </Link>
      {!compact && <>
        <nav className={`main-nav ${menuOpen ? "is-open" : ""}`} aria-label="Navegação principal">
          {nav.map(item => <a key={item.href} href={item.href} onClick={() => setMenuOpen(false)}>{item.label}</a>)}
          <Link className="nav-account" href="/minha-conta" onClick={() => setMenuOpen(false)}>Minha conta</Link>
        </nav>
        <Link className="button button-small button-ink header-cta" href="/agendar">Agendar <ArrowUpRight size={15} /></Link>
        <button className="menu-toggle" aria-label={menuOpen ? "Fechar menu" : "Abrir menu"} onClick={() => setMenuOpen(v => !v)}>{menuOpen ? <X /> : <Menu />}</button>
      </>}
    </header>
    {children}
    {!compact && <footer className="site-footer">
      <div className="footer-brand"><span><strong>{settings.businessName}</strong><small>Um ritual de cuidado, feito para você.</small></span></div>
      <div className="footer-links"><a href="/#servicos">Serviços</a><Link href="/agendar">Agendar</Link><Link href="/minha-conta">Minha conta</Link><Link href="/admin">Acesso do estúdio</Link></div>
      <p>© {new Date().getFullYear()} {settings.businessName}. Feito com carinho.</p>
    </footer>}
  </div>;
}
