"use client";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Home, Plus, Settings, Users } from "lucide-react";
import { StoreProvider, useStore } from "@/lib/store";
import { BASE, aRelancer, cx, lienWhatsAppWeb } from "@/lib/utils";
import { Demarrage, ErreurStockage } from "./Acces";
import { FeuilleNote, FormulaireClient } from "./Formulaires";

export function appliquerTheme() {
  const t = localStorage.getItem("aplacados-theme") || "auto";
  const sombre = t === "sombre" || (t === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("sombre", sombre);
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute("content", sombre ? "#060B16" : "#F3F6FA");
}

function Onglets() {
  const chemin = usePathname();
  const { clients, ouvrirFormClient, sauvegardeEnRetard } = useStore();
  const nb = clients.filter(aRelancer).length;
  const actif = (p: string) => p === "/" ? chemin === "/" : chemin.startsWith(p) || (p === "/clients" && chemin.startsWith("/client"));
  const O = ({ href, icone, texte, badge }: { href: string; icone: ReactNode; texte: string; badge?: number }) => (
    <Link href={href} className="onglet appui" data-on={actif(href)}>
      {icone}<span>{texte}</span>{badge ? <span className="compteur">{badge > 99 ? "99+" : badge}</span> : null}
    </Link>
  );
  return (
    <nav className="barre-onglets verre-fort" aria-label="Navigation principale">
      <O href="/" icone={<Home size={22} />} texte="Accueil" />
      <O href="/clients/" icone={<Users size={22} />} texte="Clients" />
      <button className="onglet-plus appui" onClick={() => ouvrirFormClient()} aria-label="Ajouter un client"><Plus size={26} strokeWidth={2.4} /></button>
      <O href="/relances/" icone={<Bell size={22} />} texte="Relances" badge={nb} />
      <O href="/reglages/" icone={<Settings size={22} />} texte="Réglages" badge={sauvegardeEnRetard ? 1 : undefined} />
    </nav>
  );
}

function Toasts() {
  const { toasts } = useStore();
  return (
    <div className="toast-pile" aria-live="polite">
      {toasts.map(t => <div key={t.id} className={cx("toast verre-fort", t.type === "erreur" && "!text-[var(--rouge)]")}>{t.texte}</div>)}
    </div>
  );
}

function Contenu({ children }: { children: ReactNode }) {
  const { etat } = useStore();
  if (etat === "chargement") return <Demarrage />;
  if (etat === "erreur") return <ErreurStockage />;
  return (
    <>
      <main className="contenu">{children}</main>
      <Onglets />
      <FormulaireClient />
      <FeuilleNote />
    </>
  );
}

export function Coque({ children }: { children: ReactNode }) {
  const [pret, setPret] = useState(false);
  useEffect(() => {
    appliquerTheme(); setPret(true);
    const mq = matchMedia("(prefers-color-scheme: dark)"); mq.addEventListener("change", appliquerTheme);
    // WhatsApp : si l'app WhatsApp ne s'ouvre pas (pas installée), on passe par wa.me
    const surClic = (e: MouseEvent) => {
      const a = (e.target as Element)?.closest?.('a[href^="whatsapp://send"]') as HTMLAnchorElement | null; if (!a) return;
      const secours = setTimeout(() => { if (!document.hidden) location.href = lienWhatsAppWeb(a.href); }, 1800);
      const annuler = () => { if (document.hidden) { clearTimeout(secours); document.removeEventListener("visibilitychange", annuler); } };
      document.addEventListener("visibilitychange", annuler);
      window.addEventListener("pagehide", () => clearTimeout(secours), { once: true });
    };
    document.addEventListener("click", surClic);
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register(`${BASE}/sw.js`, { scope: `${BASE}/` }).catch(() => {});
      // Ancienne installation (/clients/) : on la retire
      navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => { const p = new URL(r.scope).pathname; if (p.startsWith(`${BASE}/`) && p !== `${BASE}/`) r.unregister(); })).catch(() => {});
    }
    return () => { mq.removeEventListener("change", appliquerTheme); document.removeEventListener("click", surClic); };
  }, []);
  if (!pret) return <Demarrage />;
  return <StoreProvider><Contenu>{children}</Contenu><Toasts /></StoreProvider>;
}
