"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, ChevronRight, Search, Sparkles, Trophy, UserPlus, Users, Flame, Save, Maximize, X } from "lucide-react";
import { useStore } from "@/lib/store";
import { TYPES_ACTIVITE, aRelancer, cx, estInstallee, etatRelance, ilYa, quand } from "@/lib/utils";
import { Avatar, Logo } from "@/components/ui";

function Tuile({ valeur, libelle, icone, href, accent, sous, i }: { valeur: number | string; libelle: string; icone: React.ReactNode; href: string; accent: string; sous?: string; i: number }) {
  return (
    <Link href={href} className="verre carte appui p-4 no-underline text-inherit entre block" style={{ animationDelay: `${i * 40}ms` }}>
      <div className="flex items-center justify-between">
        <div className="grid h-9 w-9 place-items-center rounded-xl" style={{ background: accent + "1F", color: accent }}>{icone}</div>
        <ChevronRight size={16} className="t3" />
      </div>
      <div className="chiffre mt-3 text-[30px] font-extrabold leading-none tracking-tight">{valeur}</div>
      <div className="t2 mt-1 text-[14px] font-semibold">{libelle}</div>
      {sous && <div className="t3 text-[12.5px] mt-0.5">{sous}</div>}
    </Link>
  );
}

export default function Tableau() {
  const { clients, activites, ouvrirFormClient, sauvegardeEnRetard, derniereSauvegarde } = useStore();
  const router = useRouter();
  const [proposerPleinEcran, setProposerPleinEcran] = useState(false);
  useEffect(() => { setProposerPleinEcran(!estInstallee() && localStorage.getItem("aplacados-plein-ecran-vu") !== "1"); }, []);

  const s = useMemo(() => {
    const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0);
    const gagnes = clients.filter(c => c.statut === "Client gagné").length, perdus = clients.filter(c => c.statut === "Perdu").length;
    return {
      total: clients.length,
      nouveaux: clients.filter(c => new Date(c.date_ajout) >= d).length,
      interesses: clients.filter(c => c.statut === "Intéressé" || c.statut === "En discussion").length,
      relances: clients.filter(aRelancer).length,
      retard: clients.filter(c => etatRelance(c) === "retard").length,
      gagnes, taux: gagnes + perdus ? Math.round((gagnes / (gagnes + perdus)) * 100) : null,
    };
  }, [clients]);

  const aRelancerAuj = useMemo(() => clients.filter(aRelancer).sort((a, b) => a.prochaine_relance!.localeCompare(b.prochaine_relance!)).slice(0, 4), [clients]);
  const recentes = useMemo(() => activites.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8), [activites]);
  const nomClient = (id: string) => clients.find(c => c.id === id);
  const h = new Date().getHours();
  const salut = h < 5 ? "Bonsoir" : h < 18 ? "Bonjour" : "Bonsoir";
  const date = new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });

  return (
    <div>
      <div className="mb-6 flex justify-center entre">
        <Logo taille="md" />
      </div>
      <header className="mb-5 entre">
        <div className="t2 text-[15px] font-medium first-letter:uppercase">{date}</div>
        <h1 className="grand-titre">{salut}</h1>
      </header>

      {proposerPleinEcran && (
        <div className="verre carte mb-4 flex items-center gap-3 p-4 entre">
          <Link href="/reglages/#installer" className="flex min-w-0 flex-1 items-center gap-3 no-underline text-inherit">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--verre-ligne)]"><Maximize size={20} /></div>
            <div className="min-w-0"><div className="font-bold">Passer en plein écran</div><div className="t2 text-[14px]">Ajoutez l'app à l'écran d'accueil · touchez ici</div></div>
          </Link>
          <button className="btn btn-lien !px-1" aria-label="Masquer" onClick={() => { localStorage.setItem("aplacados-plein-ecran-vu", "1"); setProposerPleinEcran(false); }}><X size={18} /></button>
        </div>
      )}

      {sauvegardeEnRetard && (
        <Link href="/reglages/" className="verre carte appui mb-4 flex items-center gap-3 p-4 no-underline text-inherit entre" style={{ background: "linear-gradient(110deg, rgba(245,158,11,.18), rgba(245,158,11,0) 55%), var(--verre)" }}>
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[rgba(245,158,11,0.14)] text-[#B45309]"><Save size={20} /></div>
          <div className="min-w-0 flex-1">
            <div className="font-bold">Pensez à sauvegarder</div>
            <div className="t2 text-[14px]">{derniereSauvegarde ? `Dernière sauvegarde : ${ilYa(derniereSauvegarde)}` : "Aucune sauvegarde pour l'instant"} · touchez ici</div>
          </div>
        </Link>
      )}

      <form onSubmit={e => { e.preventDefault(); const q = new FormData(e.currentTarget).get("q"); router.push(`/clients/?q=${encodeURIComponent(String(q || ""))}`); }}
        className="verre carte flex items-center gap-2 px-4 entre" role="search">
        <Search size={19} className="t3 shrink-0" />
        <input name="q" type="search" className="h-[52px] flex-1 bg-transparent outline-none placeholder:text-[var(--texte-3)]" placeholder="Rechercher un client, une société, une ville…" enterKeyHint="search" />
      </form>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <button className="btn btn-principal appui" onClick={() => ouvrirFormClient()}><UserPlus size={19} />Nouveau client</button>
        <Link href="/clients/" className="btn btn-verre appui no-underline"><Users size={19} />Tous les clients</Link>
      </div>

      <h2 className="titre-section mt-7 mb-3 px-1">Vue d'ensemble</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Tuile i={0} valeur={s.total} libelle="Clients au total" icone={<Users size={19} />} href="/clients/" accent="#2FA9B9" />
        <Tuile i={1} valeur={s.nouveaux} libelle="Nouveaux" sous="ce mois-ci" icone={<Sparkles size={19} />} href="/clients/?tri=recent" accent="#3B82F6" />
        <Tuile i={2} valeur={s.interesses} libelle="Intéressés" sous="intéressés et en discussion" icone={<Flame size={19} />} href="/clients/?statut=interesses" accent="#F59E0B" />
        <Tuile i={3} valeur={s.relances} libelle="À relancer" sous={s.retard ? `dont ${s.retard} en retard` : "aujourd'hui"} icone={<Bell size={19} />} href="/relances/" accent="#E5484D" />
        <Tuile i={4} valeur={s.gagnes} libelle="Clients gagnés" sous={s.taux === null ? undefined : `${s.taux} % de réussite`} icone={<Trophy size={19} />} href="/clients/?statut=Client%20gagn%C3%A9" accent="#10B981" />
      </div>

      {aRelancerAuj.length > 0 && <>
        <div className="mt-7 mb-3 flex items-center justify-between px-1">
          <h2 className="titre-section">À relancer aujourd'hui</h2>
          <Link href="/relances/" className="text-[14px] font-semibold text-[var(--accent)] no-underline">Tout voir</Link>
        </div>
        <div className="verre carte overflow-hidden">
          {aRelancerAuj.map(c => (
            <Link key={c.id} href={`/client/?id=${c.id}`} className="ligne appui flex items-center gap-3 px-4 py-3 no-underline text-inherit">
              <Avatar nom={c.nom} taille={38} />
              <div className="min-w-0 flex-1"><div className="truncate font-semibold">{c.nom}</div><div className="t2 truncate text-[13.5px]">{c.relance_note || c.type_projet || c.ville || "Relance"}</div></div>
              <span className={cx("text-[13px] font-semibold", etatRelance(c) === "retard" ? "text-[var(--rouge)]" : "text-[#C77700]")}>{quand(c.prochaine_relance!)}</span>
            </Link>
          ))}
        </div>
      </>}

      <h2 className="titre-section mt-7 mb-3 px-1">Activité récente</h2>
      {recentes.length ? (
        <div className="verre carte overflow-hidden">
          {recentes.map(a => {
            const c = nomClient(a.client_id); if (!c) return null;
            return (
              <Link key={a.id} href={`/client/?id=${c.id}`} className="ligne appui flex items-start gap-3 px-4 py-3 no-underline text-inherit">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--verre-ligne)] text-[16px]">{TYPES_ACTIVITE[a.type].emoji}</div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2"><span className="truncate font-semibold">{c.nom}</span><span className="t3 shrink-0 text-[12.5px]">{ilYa(a.date)}</span></div>
                  <div className="t2 line-clamp-2 text-[14px]">{TYPES_ACTIVITE[a.type].libelle !== "Mise à jour" ? TYPES_ACTIVITE[a.type].libelle + " · " : ""}{a.contenu}</div>
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="verre carte p-5 text-center t2">Aucune activité pour l'instant. Ajoutez votre premier client avec le bouton <b>+</b>.</div>
      )}

    </div>
  );
}
