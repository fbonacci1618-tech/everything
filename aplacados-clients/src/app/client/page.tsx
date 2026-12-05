"use client";
import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { BellPlus, Briefcase, Building2, CalendarClock, CalendarPlus, Check, ChevronLeft, Clock, Mail, MapPin, MessageCircle, NotebookPen, Pencil, Phone, Trash2, UserRound } from "lucide-react";
import { useStore } from "@/lib/store";
import { STATUTS, type Activite, type Client } from "@/lib/types";
import { TYPES_ACTIVITE, cx, dateCourte, dateLongue, etatRelance, heure, lienEmail, lienTel, lienWhatsApp, numeroWhatsApp, ouvrirIcs, quand } from "@/lib/utils";
import { FeuilleRelance } from "@/components/Formulaires";
import { Avatar, PastilleStatut, Vide } from "@/components/ui";

function Info({ icone, libelle, valeur, href }: { icone: React.ReactNode; libelle: string; valeur: string; href?: string }) {
  const corps = <>
    <div className="t3 shrink-0">{icone}</div>
    <div className="min-w-0 flex-1"><div className="t3 text-[12.5px] font-semibold">{libelle}</div><div className={cx("truncate text-[15.5px]", href && "text-[var(--accent)] font-medium")}>{valeur || "—"}</div></div>
  </>;
  return href && valeur ? <a href={href} className="ligne appui flex items-center gap-3 px-4 py-3 no-underline text-inherit">{corps}</a> : <div className="ligne flex items-center gap-3 px-4 py-3">{corps}</div>;
}

function groupesParJour(liste: Activite[]) {
  const g: { jour: string; items: Activite[] }[] = [];
  for (const a of liste) {
    const j = dateLongue(a.date);
    if (!g.length || g[g.length - 1].jour !== j) g.push({ jour: j, items: [] });
    g[g.length - 1].items.push(a);
  }
  return g;
}

function Fiche() {
  const params = useSearchParams();
  const router = useRouter();
  const id = params.get("id") || "";
  const { clients, activites, changerStatut, supprimerClient, ouvrirFormClient, ouvrirNote, noterContact, toast } = useStore();
  const c = clients.find(x => x.id === id) as Client | undefined;
  const [onglet, setOnglet] = useState<"notes" | "historique">("notes");
  const [relance, setRelance] = useState<"planifier" | "faite" | null>(null);

  const acts = useMemo(() => activites.filter(a => a.client_id === id).sort((a, b) => b.date.localeCompare(a.date)), [activites, id]);
  const notes = acts.filter(a => a.type !== "systeme" && a.type !== "relance");

  if (!c) return (
    <div className="pt-4">
      <Link href="/clients/" className="btn btn-lien !px-0 no-underline"><ChevronLeft size={20} />Clients</Link>
      <Vide icone={<UserRound size={24} />} titre="Client introuvable" texte="Ce client a peut-être été supprimé." />
    </div>
  );

  const etat = etatRelance(c);
  const wa = numeroWhatsApp(c);
  const supprimer = async () => {
    if (!confirm(`Supprimer définitivement ${c.nom} et toutes ses notes ?`)) return;
    try { await supprimerClient(c.id); toast("Client supprimé"); router.replace("/clients/"); } catch { /* affiché */ }
  };

  return (
    <div>
      <div className="mb-3 flex items-center justify-between entre">
        <button onClick={() => (history.length > 1 ? router.back() : router.push("/clients/"))} className="btn btn-lien !px-0"><ChevronLeft size={22} />Retour</button>
        <button onClick={() => ouvrirFormClient(c)} className="btn btn-verre !min-h-[40px] !rounded-full !px-4 text-[15px]"><Pencil size={16} />Modifier</button>
      </div>

      {/* En-tête du client */}
      <section className="verre-fort carte p-5 text-center entre">
        <div className="flex justify-center"><Avatar nom={c.nom} taille={76} /></div>
        <h1 className="mt-3 text-[26px] font-extrabold tracking-tight leading-tight">{c.nom}</h1>
        {(c.societe || c.ville) && <div className="t2 mt-0.5 text-[15px]">{[c.societe, c.ville].filter(Boolean).join(" · ")}</div>}
        <div className="mt-2.5 flex justify-center"><PastilleStatut statut={c.statut} /></div>
        <div className="mt-5 grid grid-cols-4 gap-2">
          {[
            { href: c.telephone ? lienTel(c.telephone) : "", icone: <Phone size={20} />, texte: "Appeler", type: "appel" as const },
            { href: wa ? lienWhatsApp(wa) : "", icone: <MessageCircle size={20} />, texte: "WhatsApp", type: "whatsapp" as const, ext: true },
            { href: c.email ? lienEmail(c.email) : "", icone: <Mail size={20} />, texte: "E-mail", type: "email" as const },
          ].map(b => b.href ? (
            <a key={b.texte} href={b.href} target={b.ext ? "_blank" : undefined} rel="noopener" onClick={() => noterContact(c.id, b.type)}
              className="verre carte appui flex flex-col items-center gap-1 py-3 text-[12.5px] font-semibold no-underline text-inherit">{b.icone}{b.texte}</a>
          ) : (
            <div key={b.texte} className="verre carte flex flex-col items-center gap-1 py-3 text-[12.5px] font-semibold opacity-40">{b.icone}{b.texte}</div>
          ))}
          <button onClick={() => ouvrirNote({ clientId: c.id })} className="verre carte appui flex flex-col items-center gap-1 py-3 text-[12.5px] font-semibold"><NotebookPen size={20} />Note</button>
        </div>
      </section>

      {/* Statut */}
      <h2 className="titre-section mt-6 mb-2.5 px-1">Statut</h2>
      <div className="defile-x">
        {STATUTS.map(s => <button key={s} className="puce" data-on={c.statut === s} onClick={() => changerStatut(c.id, s)}>{s}</button>)}
      </div>

      {/* Relance */}
      <h2 className="titre-section mt-6 mb-2.5 px-1">Prochaine relance</h2>
      <section className={cx("verre carte p-4 entre", etat === "retard" && "!border-[rgba(229,72,77,0.35)]")}>
        {c.prochaine_relance ? <>
          <div className="flex items-start gap-3">
            <div className={cx("grid h-11 w-11 shrink-0 place-items-center rounded-2xl", etat === "retard" ? "bg-[rgba(229,72,77,0.12)] text-[var(--rouge)]" : etat === "aujourdhui" ? "bg-[rgba(245,158,11,0.14)] text-[#C77700]" : "bg-[var(--verre-ligne)]")}><CalendarClock size={21} /></div>
            <div className="min-w-0 flex-1">
              <div className="text-[17px] font-bold">{quand(c.prochaine_relance)}</div>
              <div className={cx("text-[13.5px] font-semibold", etat === "retard" ? "text-[var(--rouge)]" : "t2")}>{etat === "retard" ? "En retard" : etat === "aujourdhui" ? "Aujourd'hui" : dateCourte(c.prochaine_relance)}</div>
              {c.relance_note && <div className="t2 mt-1 text-[14.5px]">{c.relance_note}</div>}
            </div>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2">
            <button className="btn btn-principal !min-h-[44px] !px-2 text-[14.5px]" onClick={() => setRelance("faite")}><Check size={17} />Faite</button>
            <button className="btn btn-verre !min-h-[44px] !px-2 text-[14.5px]" onClick={() => setRelance("planifier")}><Pencil size={16} />Modifier</button>
            <button className="btn btn-verre !min-h-[44px] !px-2 text-[14.5px]" onClick={() => ouvrirIcs(c)}><CalendarPlus size={17} />Calendrier</button>
          </div>
        </> : (
          <button className="btn btn-verre w-full" onClick={() => setRelance("planifier")}><BellPlus size={19} />Planifier une relance</button>
        )}
      </section>

      {/* Coordonnées */}
      <h2 className="titre-section mt-6 mb-2.5 px-1">Informations</h2>
      <section className="verre carte overflow-hidden entre">
        <Info icone={<Phone size={18} />} libelle="Téléphone" valeur={c.telephone} href={c.telephone ? lienTel(c.telephone) : undefined} />
        <Info icone={<MessageCircle size={18} />} libelle="WhatsApp" valeur={wa} href={wa ? lienWhatsApp(wa) : undefined} />
        <Info icone={<Mail size={18} />} libelle="E-mail" valeur={c.email} href={c.email ? lienEmail(c.email) : undefined} />
        <Info icone={<Building2 size={18} />} libelle="Société" valeur={c.societe} />
        <Info icone={<MapPin size={18} />} libelle="Ville" valeur={c.ville} />
        <Info icone={<Briefcase size={18} />} libelle="Type de projet" valeur={c.type_projet} />
        <Info icone={<CalendarPlus size={18} />} libelle="Date d'ajout" valeur={dateCourte(c.date_ajout)} />
        <Info icone={<Clock size={18} />} libelle="Dernier contact" valeur={c.dernier_contact ? quand(c.dernier_contact) : "Jamais"} />
      </section>

      {/* Notes et historique */}
      <div className="mt-7 mb-3 flex items-center gap-2">
        <div className="verre flex flex-1 rounded-full p-1">
          {(["notes", "historique"] as const).map(o => (
            <button key={o} onClick={() => setOnglet(o)} className={cx("h-10 flex-1 rounded-full text-[14.5px] font-semibold transition-all", onglet === o ? "bg-[var(--marine)] text-[var(--fond)] shadow" : "t2")}>
              {o === "notes" ? `Notes (${notes.length})` : `Historique (${acts.length})`}
            </button>
          ))}
        </div>
      </div>

      {onglet === "notes" ? (
        <div className="space-y-2.5">
          <button className="btn btn-principal w-full" onClick={() => ouvrirNote({ clientId: c.id })}><NotebookPen size={19} />Ajouter une note</button>
          {notes.length ? notes.map((n, i) => (
            <button key={n.id} onClick={() => ouvrirNote({ clientId: c.id, note: n })} className="verre carte appui block w-full p-4 text-left entre" style={{ animationDelay: `${Math.min(i, 10) * 25}ms` }}>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold t2">{TYPES_ACTIVITE[n.type].emoji} {TYPES_ACTIVITE[n.type].libelle}</span>
                <span className="t3 text-[12.5px] font-medium">{dateCourte(n.date)} · {heure(n.date)}</span>
              </div>
              <div className="whitespace-pre-wrap text-[15.5px] leading-snug">{n.contenu}</div>
            </button>
          )) : <Vide icone={<NotebookPen size={24} />} titre="Aucune note" texte="Après chaque appel, message ou rendez-vous, ajoutez une note." />}
        </div>
      ) : (
        <div className="space-y-5">
          {acts.length ? groupesParJour(acts).map(g => (
            <div key={g.jour}>
              <div className="titre-section mb-2 px-1 first-letter:uppercase !normal-case !tracking-normal !text-[13.5px]">{g.jour}</div>
              <div className="verre carte relative overflow-hidden py-1">
                {g.items.map(a => (
                  <div key={a.id} className="relative flex gap-3 px-4 py-2.5">
                    <div className="relative z-[1] grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--verre-fort)] text-[14px] shadow-sm">{TYPES_ACTIVITE[a.type].emoji}</div>
                    <div className="min-w-0 flex-1 pt-1">
                      <div className="flex justify-between gap-2"><span className="text-[13px] font-semibold t2">{TYPES_ACTIVITE[a.type].libelle}</span><span className="t3 text-[12.5px]">{heure(a.date)}</span></div>
                      <div className="whitespace-pre-wrap text-[15px]">{a.contenu}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )) : <Vide icone={<Clock size={24} />} titre="Historique vide" />}
        </div>
      )}

      <button className="btn btn-danger mt-10 w-full" onClick={supprimer}><Trash2 size={18} />Supprimer ce client</button>
      <FeuilleRelance client={relance ? c : null} mode={relance || "planifier"} onFermer={() => setRelance(null)} />
    </div>
  );
}

export default function Page() { return <Suspense><Fiche /></Suspense>; }
