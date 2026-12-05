"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { BellRing, CalendarPlus, Check, MessageCircle, Phone } from "lucide-react";
import { useStore } from "@/lib/store";
import type { Client } from "@/lib/types";
import { JOUR, cx, etatRelance, finJour, lienTel, lienWhatsApp, numeroWhatsApp, ouvrirIcs, quand } from "@/lib/utils";
import { FeuilleRelance } from "@/components/Formulaires";
import { Avatar, EnTete, PastilleStatut, Vide } from "@/components/ui";

function LigneRelance({ c, onFaite }: { c: Client; onFaite: () => void }) {
  const { noterContact } = useStore();
  const etat = etatRelance(c), wa = numeroWhatsApp(c);
  return (
    <div className={cx("verre carte p-3.5 entre", etat === "retard" && "!border-[rgba(229,72,77,0.3)]")}>
      <Link href={`/client/?id=${c.id}`} className="appui flex items-center gap-3 no-underline text-inherit">
        <Avatar nom={c.nom} taille={42} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold text-[16px]">{c.nom}</div>
          <div className={cx("text-[13.5px] font-semibold", etat === "retard" ? "text-[var(--rouge)]" : etat === "aujourdhui" ? "text-[#C77700]" : "t2")}>{quand(c.prochaine_relance!)}</div>
          {c.relance_note && <div className="t2 truncate text-[14px]">{c.relance_note}</div>}
        </div>
        <PastilleStatut statut={c.statut} className="hidden sm:inline-flex" />
      </Link>
      <div className="mt-3 flex gap-2">
        {c.telephone && <a href={lienTel(c.telephone)} onClick={() => noterContact(c.id, "appel")} className="btn btn-verre !min-h-[42px] flex-1 !px-2 text-[14px] no-underline"><Phone size={16} />Appeler</a>}
        {wa && <a href={lienWhatsApp(wa)} target="_blank" rel="noopener" onClick={() => noterContact(c.id, "whatsapp")} className="btn btn-verre !min-h-[42px] flex-1 !px-2 text-[14px] no-underline"><MessageCircle size={16} />WhatsApp</a>}
        <button onClick={() => ouvrirIcs(c)} className="btn btn-verre btn-rond !h-[42px] !w-[42px]" aria-label="Ajouter au Calendrier"><CalendarPlus size={17} /></button>
        <button onClick={onFaite} className="btn btn-principal !min-h-[42px] !px-3.5 text-[14px]"><Check size={16} />Faite</button>
      </div>
    </div>
  );
}

export default function Relances() {
  const { clients } = useStore();
  const [faite, setFaite] = useState<Client | null>(null);
  const groupes = useMemo(() => {
    const avec = clients.filter(c => c.prochaine_relance).sort((a, b) => a.prochaine_relance!.localeCompare(b.prochaine_relance!));
    const now = Date.now(), finSemaine = finJour(now + 7 * JOUR);
    return [
      { titre: "En retard", rouge: true, items: avec.filter(c => etatRelance(c) === "retard") },
      { titre: "Aujourd'hui", items: avec.filter(c => etatRelance(c) === "aujourdhui") },
      { titre: "7 prochains jours", items: avec.filter(c => { const t = new Date(c.prochaine_relance!).getTime(); return t > finJour(now) && t <= finSemaine; }) },
      { titre: "Plus tard", items: avec.filter(c => new Date(c.prochaine_relance!).getTime() > finSemaine) },
    ];
  }, [clients]);
  const total = groupes.reduce((t, g) => t + g.items.length, 0);
  const sans = clients.filter(c => !c.prochaine_relance && c.statut !== "Client gagné" && c.statut !== "Perdu").length;

  return (
    <div>
      <EnTete titre="Relances" sousTitre={`${groupes[0].items.length + groupes[1].items.length} à faire aujourd'hui`} />
      {total === 0 ? (
        <Vide icone={<BellRing size={24} />} titre="Aucune relance prévue" texte="Planifiez une relance depuis la fiche d'un client." />
      ) : groupes.map(g => g.items.length > 0 && (
        <section key={g.titre} className="mb-6">
          <h2 className={cx("titre-section mb-2.5 flex items-center gap-2 px-1", g.rouge && "!text-[var(--rouge)]")}>{g.titre}<span className="rounded-full bg-[var(--verre-ligne)] px-2 py-0.5 text-[12px]">{g.items.length}</span></h2>
          <div className="space-y-2.5">{g.items.map(c => <LigneRelance key={c.id} c={c} onFaite={() => setFaite(c)} />)}</div>
        </section>
      ))}
      {sans > 0 && (
        <Link href="/clients/?relance=aucune" className="verre carte appui mt-2 flex items-center justify-between p-4 no-underline text-inherit">
          <span className="t2 text-[15px]"><b className="text-[var(--texte)]">{sans}</b> client{sans > 1 ? "s" : ""} en cours sans relance prévue</span>
          <span className="text-[14px] font-semibold text-[var(--accent)]">Voir</span>
        </Link>
      )}
      <FeuilleRelance client={faite} mode="faite" onFermer={() => setFaite(null)} />
    </div>
  );
}
