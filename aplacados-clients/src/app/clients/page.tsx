"use client";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Search, SlidersHorizontal, Users, X } from "lucide-react";
import { useStore } from "@/lib/store";
import { STATUTS, type Statut } from "@/lib/types";
import { debutJour, etatRelance, finJour, JOUR, normaliser } from "@/lib/utils";
import { CarteClient } from "@/components/CarteClient";
import { Champ, EnTete, Feuille, Vide } from "@/components/ui";

type FiltreRelance = "" | "retard" | "aujourdhui" | "semaine" | "avenir" | "aucune";
type Tri = "recent" | "nom" | "relance" | "contact";
const LIB_RELANCE: Record<FiltreRelance, string> = { "": "Toutes", retard: "En retard", aujourdhui: "Aujourd'hui", semaine: "Cette semaine", avenir: "À venir", aucune: "Sans relance" };
const LIB_TRI: Record<Tri, string> = { recent: "Ajout récent", nom: "Nom (A → Z)", relance: "Prochaine relance", contact: "Dernier contact" };

function ListeClients() {
  const { clients, ouvrirFormClient } = useStore();
  const params = useSearchParams();
  const [q, setQ] = useState("");
  const [statut, setStatut] = useState<Statut | "" | "interesses">("");
  const [ville, setVille] = useState("");
  const [projet, setProjet] = useState("");
  const [relance, setRelance] = useState<FiltreRelance>("");
  const [tri, setTri] = useState<Tri>("recent");
  const [filtresOuverts, setFiltresOuverts] = useState(false);

  useEffect(() => {
    setQ(params.get("q") || "");
    const s = params.get("statut") || "";
    setStatut((STATUTS as readonly string[]).includes(s) || s === "interesses" ? (s as Statut) : "");
    const t = params.get("tri"); if (t && t in LIB_TRI) setTri(t as Tri);
    const r = params.get("relance"); if (r && r in LIB_RELANCE) setRelance(r as FiltreRelance);
  }, [params]);

  const villes = useMemo(() => [...new Set(clients.map(c => c.ville).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr")), [clients]);
  const projets = useMemo(() => [...new Set(clients.map(c => c.type_projet).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr")), [clients]);

  const liste = useMemo(() => {
    const nq = normaliser(q.trim()), chiffres = q.replace(/\D/g, "");
    const maintenant = Date.now(), finSemaine = finJour(maintenant + 6 * JOUR);
    return clients.filter(c => {
      if (statut === "interesses") { if (c.statut !== "Intéressé" && c.statut !== "En discussion") return false; }
      else if (statut && c.statut !== statut) return false;
      if (ville && c.ville !== ville) return false;
      if (projet && c.type_projet !== projet) return false;
      if (relance) {
        const e = etatRelance(c);
        if (relance === "semaine") { if (!c.prochaine_relance || new Date(c.prochaine_relance).getTime() < debutJour(maintenant) || new Date(c.prochaine_relance).getTime() > finSemaine) return false; }
        else if (e !== relance) return false;
      }
      if (!nq) return true;
      if (chiffres.length >= 3 && (c.telephone + c.whatsapp).replace(/\D/g, "").includes(chiffres)) return true;
      return [c.nom, c.societe, c.ville, c.type_projet, c.email].some(v => normaliser(v).includes(nq));
    }).sort((a, b) => {
      if (tri === "nom") return a.nom.localeCompare(b.nom, "fr");
      if (tri === "relance") return (a.prochaine_relance || "9999").localeCompare(b.prochaine_relance || "9999");
      if (tri === "contact") return (b.dernier_contact || "").localeCompare(a.dernier_contact || "");
      return b.date_ajout.localeCompare(a.date_ajout);
    });
  }, [clients, q, statut, ville, projet, relance, tri]);

  const nbFiltres = [ville, projet, relance].filter(Boolean).length + (tri !== "recent" ? 1 : 0);
  const reinitialiser = () => { setVille(""); setProjet(""); setRelance(""); setTri("recent"); };

  return (
    <div>
      <EnTete titre="Clients" sousTitre={`${clients.length} client${clients.length > 1 ? "s" : ""}`} />
      <div className="flex gap-2 entre">
        <div className="verre carte flex flex-1 items-center gap-2 px-4">
          <Search size={19} className="t3 shrink-0" />
          <input type="search" value={q} onChange={e => setQ(e.target.value)} className="h-[50px] min-w-0 flex-1 bg-transparent outline-none placeholder:text-[var(--texte-3)]" placeholder="Nom, société, ville, projet…" aria-label="Rechercher" />
          {q && <button onClick={() => setQ("")} className="t3" aria-label="Effacer"><X size={18} /></button>}
        </div>
        <button className="btn btn-verre !h-[52px] !w-[52px] !p-0 !rounded-[22px] relative appui" onClick={() => setFiltresOuverts(true)} aria-label="Filtres">
          <SlidersHorizontal size={20} />
          {nbFiltres > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-[var(--rouge)] px-1 text-[11px] font-bold text-white">{nbFiltres}</span>}
        </button>
      </div>
      <div className="defile-x mt-3 entre">
        <button className="puce" data-on={statut === ""} onClick={() => setStatut("")}>Tous</button>
        {STATUTS.map(s => <button key={s} className="puce" data-on={statut === s} onClick={() => setStatut(statut === s ? "" : s)}>{s}</button>)}
      </div>
      {statut === "interesses" && <div className="t2 mt-2 px-1 text-[14px]">Intéressés et en discussion · <button className="btn-lien font-semibold text-[var(--accent)]" onClick={() => setStatut("")}>Effacer</button></div>}

      <div className="mt-4 space-y-2.5">
        {liste.length ? liste.map((c, i) => <CarteClient key={c.id} c={c} index={i} />) : clients.length ? (
          <Vide icone={<Search size={24} />} titre="Aucun résultat" texte="Essayez un autre mot ou retirez des filtres."
            action={<button className="btn btn-verre" onClick={() => { setQ(""); setStatut(""); reinitialiser(); }}>Tout afficher</button>} />
        ) : (
          <Vide icone={<Users size={24} />} titre="Aucun client" texte="Ajoutez votre premier client pour commencer."
            action={<button className="btn btn-principal" onClick={() => ouvrirFormClient()}>Ajouter un client</button>} />
        )}
      </div>

      <Feuille ouverte={filtresOuverts} onFermer={() => setFiltresOuverts(false)} titre="Filtres"
        action={nbFiltres ? <button className="btn btn-lien" onClick={reinitialiser}>Effacer</button> : undefined}>
        <div className="space-y-4 pt-1">
          <Champ label="Ville"><select className="champ" value={ville} onChange={e => setVille(e.target.value)}><option value="">Toutes les villes</option>{villes.map(v => <option key={v}>{v}</option>)}</select></Champ>
          <Champ label="Type de projet"><select className="champ" value={projet} onChange={e => setProjet(e.target.value)}><option value="">Tous les projets</option>{projets.map(v => <option key={v}>{v}</option>)}</select></Champ>
          <div><span className="champ-label">Date de relance</span>
            <div className="flex flex-wrap gap-2">{(Object.keys(LIB_RELANCE) as FiltreRelance[]).map(k => <button key={k} className="puce" data-on={relance === k} onClick={() => setRelance(k)}>{LIB_RELANCE[k]}</button>)}</div></div>
          <div><span className="champ-label">Trier par</span>
            <div className="flex flex-wrap gap-2">{(Object.keys(LIB_TRI) as Tri[]).map(k => <button key={k} className="puce" data-on={tri === k} onClick={() => setTri(k)}>{LIB_TRI[k]}</button>)}</div></div>
          <button className="btn btn-principal w-full" onClick={() => setFiltresOuverts(false)}>Afficher {liste.length} client{liste.length > 1 ? "s" : ""}</button>
        </div>
      </Feuille>
    </div>
  );
}

export default function Page() { return <Suspense><ListeClients /></Suspense>; }
