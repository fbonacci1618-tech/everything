"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ClipboardPaste, Contact, Loader2, MessageCircle, ScanLine, ScanText, Trash2 } from "lucide-react";
import { lireTexteColle, lireVcf, scannerCarte, scannerTexte, type InfosScan } from "@/lib/scan";
import { useStore } from "@/lib/store";
import { STATUTS, type Client, type Statut, type TypeActivite } from "@/lib/types";
import { TYPES_ACTIVITE, TYPES_NOTE, TYPES_PROJET, cx, depuisInput, versInput } from "@/lib/utils";
import { Champ, Feuille } from "./ui";

/* ---------- Client : création et modification ---------- */
const VIDE = { nom: "", societe: "", telephone: "", whatsapp: "", email: "", ville: "", type_projet: "", statut: "Nouveau" as Statut, relance: "", relance_note: "" };

export function FormulaireClient() {
  const { formClient, fermerFormClient, ajouterClient, modifierClient, ajouterActivite, clients, toast } = useStore();
  const router = useRouter();
  const c = formClient.client;
  const [v, setV] = useState(VIDE);
  const [memeNumero, setMemeNumero] = useState(true);
  const [charge, setCharge] = useState(false);
  const [scan, setScan] = useState<{ etape: string; p?: number } | null>(null);
  const [texteScan, setTexteScan] = useState("");

  const remplir = (r: Omit<InfosScan, "texte">, source: string) => {
    const trouve = (["nom", "societe", "telephone", "email", "ville"] as const).filter(k => r[k]);
    if (!trouve.length) return toast(`Aucun nom ni numéro trouvé dans ${source}`, "erreur");
    setV(s => ({ ...s, ...Object.fromEntries(trouve.map(k => [k, r[k]])) }));
    if (r.whatsapp) { setMemeNumero(false); setV(s => ({ ...s, whatsapp: r.whatsapp! })); }
    toast("Informations ajoutées ✓ Vérifiez les champs");
  };
  const coller = async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (!t.trim()) return toast("Rien à coller : copiez d'abord le numéro ou le nom dans WhatsApp", "erreur");
      remplir(lireTexteColle(t), "le texte copié");
    } catch { toast("Collage refusé : touchez « Coller » quand l'iPhone le propose", "erreur"); }
  };
  const importerContact = async (f: File) => {
    const r = lireVcf(await f.text());
    if (r) remplir(r, "la fiche contact"); else toast("Ce fichier n'est pas une fiche contact (.vcf)", "erreur");
  };
  const scanner = async (f: File) => {
    setScan({ etape: "Préparation…" });
    try {
      const r = await scannerCarte(f, (etape, p) => setScan({ etape, p }));
      const trouve = (["nom", "societe", "telephone", "email", "ville"] as const).filter(k => r[k]);
      setV(s => ({ ...s, ...Object.fromEntries(trouve.map(k => [k, r[k]])) }));
      if (r.whatsapp) { setMemeNumero(false); setV(s => ({ ...s, whatsapp: r.whatsapp! })); }
      setTexteScan(r.texte);
      toast(trouve.length ? "Carte lue ✓ Vérifiez les champs" : "Texte lu, mais aucune information reconnue", trouve.length ? "ok" : "erreur");
    } catch (e) { toast((e as Error).message || "Lecture impossible", "erreur"); }
    finally { setScan(null); }
  };

  useEffect(() => {
    if (!formClient.ouvert) return;
    setTexteScan("");
    if (c) {
      setV({ nom: c.nom, societe: c.societe, telephone: c.telephone, whatsapp: c.whatsapp, email: c.email, ville: c.ville, type_projet: c.type_projet,
        statut: c.statut, relance: c.prochaine_relance ? versInput(c.prochaine_relance) : "", relance_note: c.relance_note });
      setMemeNumero(!c.whatsapp || c.whatsapp === c.telephone);
    } else { setV(VIDE); setMemeNumero(true); }
  }, [formClient.ouvert, c]);

  const villes = useMemo(() => [...new Set(clients.map(x => x.ville).filter(Boolean))].sort(), [clients]);
  const projets = useMemo(() => [...new Set([...TYPES_PROJET, ...clients.map(x => x.type_projet).filter(Boolean)])], [clients]);
  const maj = (k: keyof typeof VIDE) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setV(s => ({ ...s, [k]: e.target.value }));

  const raccourci = (jours: number, h = 9) => { const d = new Date(); d.setDate(d.getDate() + jours); d.setHours(h, 0, 0, 0); setV(s => ({ ...s, relance: versInput(d) })); };

  const soumettre = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!v.nom.trim()) return;
    setCharge(true);
    const donnees = {
      nom: v.nom.trim(), societe: v.societe.trim(), telephone: v.telephone.trim(), whatsapp: memeNumero ? "" : v.whatsapp.trim(),
      email: v.email.trim(), ville: v.ville.trim(), type_projet: v.type_projet.trim(), statut: v.statut,
      prochaine_relance: v.relance ? depuisInput(v.relance) : null, relance_note: v.relance ? v.relance_note.trim() : "",
    };
    try {
      if (c) {
        const changements: string[] = [];
        if (c.statut !== donnees.statut) changements.push(`Statut : ${c.statut} → ${donnees.statut}`);
        if ((c.prochaine_relance || null) !== donnees.prochaine_relance) changements.push(donnees.prochaine_relance ? "Relance modifiée" : "Relance supprimée");
        await modifierClient(c.id, donnees, ["Fiche modifiée", ...changements].join(" · "));
        fermerFormClient();
      } else {
        const row = await ajouterClient({ ...donnees, dernier_contact: null });
        if (texteScan) await ajouterActivite({ client_id: row.id, type: "note", contenu: "Carte de visite scannée :\n" + texteScan, date: new Date().toISOString() });
        fermerFormClient();
        router.push(`/client/?id=${row.id}`);
      }
    } catch { /* message déjà affiché */ } finally { setCharge(false); }
  };

  return (
    <Feuille ouverte={formClient.ouvert} onFermer={fermerFormClient} titre={c ? "Modifier le client" : "Nouveau client"}>
      <form onSubmit={soumettre} className="space-y-4 pt-1">
        {!c && (
          <label className={cx("btn btn-verre w-full appui cursor-pointer", scan && "pointer-events-none opacity-80")}>
            {scan ? <Loader2 size={19} className="animate-spin" /> : <ScanLine size={19} />}
            {scan ? `${scan.etape}${scan.p !== undefined ? " " + Math.round(scan.p * 100) + " %" : ""}` : "Scanner une carte de visite"}
            <input type="file" accept="image/*" hidden disabled={!!scan} onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) scanner(f); }} />
          </label>
        )}
        {!c && (
          <div>
            <div className="grid grid-cols-3 gap-2">
              <a href="whatsapp://" className="btn btn-verre appui !min-h-[46px] !px-2 text-[14px] no-underline"><MessageCircle size={17} className="text-[#25A35A]" />WhatsApp</a>
              <button type="button" className="btn btn-verre appui !min-h-[46px] !px-2 text-[14px]" onClick={coller}><ClipboardPaste size={17} />Coller</button>
              <label className="btn btn-verre appui !min-h-[46px] !px-2 text-[14px] cursor-pointer"><Contact size={17} />Contact
                <input type="file" accept=".vcf,text/vcard,text/x-vcard" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) importerContact(f); }} />
              </label>
            </div>
            <p className="t3 mt-1.5 px-1 text-[12.5px] leading-snug">Dans WhatsApp, restez appuyé sur le numéro ou le nom › Copier, revenez ici › Coller.</p>
          </div>
        )}
        {texteScan && (
          <details className="verre carte px-4 py-3 text-[14px]">
            <summary className="cursor-pointer font-semibold">Texte lu sur la carte (gardé en note)</summary>
            <pre className="t2 mt-2 whitespace-pre-wrap font-sans">{texteScan}</pre>
          </details>
        )}
        <Champ label="Nom complet *"><input className="champ" required autoComplete="off" value={v.nom} onChange={maj("nom")} placeholder="Ex. Mme Hafsa Fawzi" /></Champ>
        <Champ label="Société"><input className="champ" autoComplete="off" value={v.societe} onChange={maj("societe")} placeholder="Facultatif" /></Champ>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Champ label="Téléphone"><input className="champ" type="tel" inputMode="tel" value={v.telephone} onChange={maj("telephone")} placeholder="06 12 34 56 78" /></Champ>
          <Champ label="E-mail"><input className="champ" type="email" inputMode="email" autoCapitalize="off" value={v.email} onChange={maj("email")} placeholder="client@exemple.com" /></Champ>
        </div>
        <label className="flex items-center gap-3 px-1 text-[15px] font-medium">
          <input type="checkbox" className="h-5 w-5 accent-[#0B1B33] dark:accent-[#7FDCE6]" checked={memeNumero} onChange={e => setMemeNumero(e.target.checked)} />
          WhatsApp sur le même numéro
        </label>
        {!memeNumero && <Champ label="Numéro WhatsApp"><input className="champ" type="tel" inputMode="tel" value={v.whatsapp} onChange={maj("whatsapp")} /></Champ>}
        <div className="grid grid-cols-2 gap-4">
          <Champ label="Ville"><input className="champ" list="dl-villes" autoComplete="off" value={v.ville} onChange={maj("ville")} placeholder="Oujda" /></Champ>
          <Champ label="Statut"><select className="champ" value={v.statut} onChange={maj("statut")}>{STATUTS.map(s => <option key={s}>{s}</option>)}</select></Champ>
        </div>
        <datalist id="dl-villes">{villes.map(x => <option key={x} value={x} />)}</datalist>
        <Champ label="Type de projet"><input className="champ" list="dl-projets" autoComplete="off" value={v.type_projet} onChange={maj("type_projet")} placeholder="Ex. Plafond acoustique" /></Champ>
        <datalist id="dl-projets">{projets.map(x => <option key={x} value={x} />)}</datalist>

        <div className="verre carte p-4 space-y-3">
          <div className="font-bold">Prochaine relance</div>
          <div className="defile-x !mx-0 !px-0">
            {[["Demain", 1], ["Dans 3 jours", 3], ["Dans 1 semaine", 7], ["Dans 2 semaines", 14]].map(([t, j]) =>
              <button type="button" key={t as string} className="puce" onClick={() => raccourci(j as number)}>{t}</button>)}
          </div>
          <input className="champ" type="datetime-local" value={v.relance} onChange={maj("relance")} aria-label="Date de relance" />
          {v.relance && <>
            <input className="champ" value={v.relance_note} onChange={maj("relance_note")} placeholder="Objet de la relance (facultatif)" />
            <button type="button" className="btn btn-lien" onClick={() => setV(s => ({ ...s, relance: "", relance_note: "" }))}>Pas de relance</button>
          </>}
        </div>
        <button className="btn btn-principal w-full" disabled={charge}>{charge && <Loader2 size={18} className="animate-spin" />}{c ? "Enregistrer" : "Ajouter le client"}</button>
      </form>
    </Feuille>
  );
}

/* ---------- Note personnelle / compte rendu de contact ---------- */
export function FeuilleNote() {
  const { feuilleNote, fermerNote, ajouterActivite, modifierActivite, supprimerActivite, clients, toast } = useStore();
  const [scan, setScan] = useState<{ etape: string; p?: number } | null>(null);
  const scanner = async (f: File) => {
    setScan({ etape: "Préparation…" });
    try {
      const t = await scannerTexte(f, (etape, p) => setScan({ etape, p }));
      setContenu(c => (c.trim() ? c.trimEnd() + "\n\n" : "") + t);
      toast("Texte ajouté ✓ Vérifiez-le avant d'enregistrer");
    } catch (e) { toast((e as Error).message || "Lecture impossible", "erreur"); }
    finally { setScan(null); }
  };
  const n = feuilleNote?.note;
  const client = clients.find(c => c.id === feuilleNote?.clientId);
  const [type, setType] = useState<TypeActivite>("note");
  const [contenu, setContenu] = useState("");
  const [date, setDate] = useState("");
  const [charge, setCharge] = useState(false);

  useEffect(() => {
    if (!feuilleNote) return;
    setType(n?.type || feuilleNote.type || "note");
    setContenu(n?.contenu || "");
    setDate(versInput(n?.date || new Date()));
  }, [feuilleNote, n]);

  if (!feuilleNote) return null;
  const soumettre = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contenu.trim()) return;
    setCharge(true);
    const iso = depuisInput(date) || new Date().toISOString();
    try {
      if (n) await modifierActivite(n.id, { type, contenu: contenu.trim(), date: iso });
      else await ajouterActivite({ client_id: feuilleNote.clientId, type, contenu: contenu.trim(), date: iso });
      fermerNote();
    } catch { /* affiché */ } finally { setCharge(false); }
  };
  const supprimer = async () => {
    if (!n || !confirm("Supprimer cette note ?")) return;
    try { await supprimerActivite(n.id); fermerNote(); } catch { /* affiché */ }
  };

  return (
    <Feuille ouverte onFermer={fermerNote} titre={n ? "Modifier la note" : "Nouvelle note"}
      action={n ? <button className="btn btn-danger btn-rond" onClick={supprimer} aria-label="Supprimer"><Trash2 size={18} /></button> : undefined}>
      <form onSubmit={soumettre} className="space-y-4 pt-1">
        {client && <div className="t2 text-[15px] px-1">Client : <b className="text-[var(--texte)]">{client.nom}</b></div>}
        <div className="defile-x !mx-0 !px-0">
          {TYPES_NOTE.map(t => <button type="button" key={t} className="puce" data-on={type === t} onClick={() => setType(t)}>{TYPES_ACTIVITE[t].emoji} {TYPES_ACTIVITE[t].libelle}</button>)}
        </div>
        <textarea className="champ !min-h-[160px]" autoFocus value={contenu} onChange={e => setContenu(e.target.value)}
          placeholder={type === "appel" ? "Compte rendu de l'appel…" : type === "rdv" ? "Compte rendu du rendez-vous…" : "Ex. Client intéressé par un plafond acoustique. Prévoir un rappel lundi matin."} />
        <label className={cx("btn btn-verre w-full appui cursor-pointer", scan && "pointer-events-none opacity-80")}>
          {scan ? <Loader2 size={19} className="animate-spin" /> : <ScanText size={19} />}
          {scan ? `${scan.etape}${scan.p !== undefined ? " " + Math.round(scan.p * 100) + " %" : ""}` : "Scanner un texte (photo)"}
          <input type="file" accept="image/*" hidden disabled={!!scan} onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) scanner(f); }} />
        </label>
        <Champ label="Date et heure"><input className="champ" type="datetime-local" value={date} onChange={e => setDate(e.target.value)} /></Champ>
        <button className="btn btn-principal w-full" disabled={charge || !contenu.trim()}>{charge && <Loader2 size={18} className="animate-spin" />}{n ? "Enregistrer" : "Ajouter la note"}</button>
      </form>
    </Feuille>
  );
}

/* ---------- Relance : planifier / marquer comme faite ---------- */
export function FeuilleRelance({ client, mode, onFermer }: { client: Client | null; mode: "planifier" | "faite"; onFermer: () => void }) {
  const { planifierRelance, relanceFaite } = useStore();
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [compteRendu, setCompteRendu] = useState("");
  const [etape, setEtape] = useState<"faite" | "planifier">(mode);
  const [charge, setCharge] = useState(false);

  useEffect(() => {
    if (!client) return;
    setEtape(mode); setCompteRendu("");
    const d = client.prochaine_relance && mode === "planifier" ? new Date(client.prochaine_relance) : (() => { const x = new Date(); x.setDate(x.getDate() + 3); x.setHours(9, 0, 0, 0); return x; })();
    setDate(versInput(d)); setNote(mode === "planifier" ? client.relance_note : "");
  }, [client, mode]);

  if (!client) return null;
  const raccourci = (jours: number) => { const d = new Date(); d.setDate(d.getDate() + jours); d.setHours(9, 0, 0, 0); setDate(versInput(d)); };
  const planifier = async () => {
    const iso = depuisInput(date); if (!iso) return;
    setCharge(true);
    try { await planifierRelance(client.id, iso, note.trim()); onFermer(); } catch { /* affiché */ } finally { setCharge(false); }
  };
  const terminer = async () => {
    setCharge(true);
    try { await relanceFaite(client.id, compteRendu.trim()); setEtape("planifier"); setNote(""); } catch { /* affiché */ } finally { setCharge(false); }
  };

  return (
    <Feuille ouverte onFermer={onFermer} titre={etape === "faite" ? "Relance effectuée" : "Planifier une relance"}>
      <div className="space-y-4 pt-1">
        <div className="t2 text-[15px] px-1">Client : <b className="text-[var(--texte)]">{client.nom}</b></div>
        {etape === "faite" ? <>
          <Champ label="Compte rendu (facultatif)"><textarea className="champ" value={compteRendu} onChange={e => setCompteRendu(e.target.value)} placeholder="Ex. Le client attend l'accord de son associé." /></Champ>
          <button className="btn btn-principal w-full" onClick={terminer} disabled={charge}>{charge && <Loader2 size={18} className="animate-spin" />}Marquer comme faite</button>
        </> : <>
          {mode === "faite" && <div className="rounded-2xl bg-[rgba(18,162,111,0.1)] px-4 py-3 font-semibold text-[var(--vert)]">✓ Relance enregistrée. Prévoir la suivante ?</div>}
          <div className="defile-x !mx-0 !px-0">
            {[["Demain", 1], ["Dans 3 jours", 3], ["Dans 1 semaine", 7], ["Dans 1 mois", 30]].map(([t, j]) =>
              <button type="button" key={t as string} className="puce" onClick={() => raccourci(j as number)}>{t}</button>)}
          </div>
          <Champ label="Date et heure"><input className="champ" type="datetime-local" value={date} onChange={e => setDate(e.target.value)} /></Champ>
          <Champ label="Objet (facultatif)"><input className="champ" value={note} onChange={e => setNote(e.target.value)} placeholder="Ex. Rappeler pour la visite du chantier" /></Champ>
          <button className={cx("btn btn-principal w-full")} onClick={planifier} disabled={charge}>{charge && <Loader2 size={18} className="animate-spin" />}Planifier la relance</button>
          {mode === "faite" && <button className="btn btn-verre w-full" onClick={onFermer}>Pas de relance pour l'instant</button>}
        </>}
      </div>
    </Feuille>
  );
}
