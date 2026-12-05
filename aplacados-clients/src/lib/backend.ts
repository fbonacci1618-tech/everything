import type { Activite, ActiviteInput, Client, Statut } from "./types";
import { STATUTS } from "./types";

/* Toutes les données restent sur l'appareil (IndexedDB). Rien n'est envoyé sur internet. */
export interface Donnees { clients: Client[]; activites: Activite[] }

const NOM_DB = "aplacados-clients";
let dbp: Promise<IDBDatabase> | null = null;
function ouvrir(): Promise<IDBDatabase> {
  return dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open(NOM_DB, 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore("clients", { keyPath: "id" });
      d.createObjectStore("activites", { keyPath: "id" }).createIndex("client_id", "client_id");
      d.createObjectStore("meta", { keyPath: "k" });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => { dbp = null; rej(new Error("Stockage indisponible sur cet appareil.")); };
  });
}
async function tx<T>(stores: string[], mode: IDBTransactionMode, fn: (t: IDBTransaction) => IDBRequest<T> | void): Promise<T> {
  const d = await ouvrir();
  return new Promise((res, rej) => {
    const t = d.transaction(stores, mode); let out: T;
    const req = fn(t); if (req) req.onsuccess = () => { out = req.result; };
    t.oncomplete = () => res(out);
    t.onerror = t.onabort = () => rej(new Error("Erreur d'enregistrement. Réessayez."));
  });
}
const tous = <T,>(s: string) => tx<T[]>([s], "readonly", t => t.objectStore(s).getAll());
const lire = <T,>(s: string, id: string) => tx<T>([s], "readonly", t => t.objectStore(s).get(id));
const ecrire = (s: string, v: unknown) => tx([s], "readwrite", t => { t.objectStore(s).put(v); });
export async function getMeta<T>(k: string): Promise<T | undefined> { return (await lire<{ v: T }>("meta", k))?.v; }
export const setMeta = (k: string, v: unknown) => ecrire("meta", { k, v });

const maintenant = () => new Date().toISOString();
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

export interface Backend {
  toutCharger(): Promise<Donnees>;
  ajouterClient(c: Partial<Client>): Promise<Client>;
  modifierClient(id: string, patch: Partial<Client>): Promise<Client>;
  supprimerClient(id: string): Promise<void>;
  ajouterActivite(a: ActiviteInput): Promise<Activite>;
  modifierActivite(id: string, patch: Partial<Activite>): Promise<Activite>;
  supprimerActivite(id: string): Promise<void>;
  remplacerTout(d: Donnees): Promise<void>;
}

class LocalBackend implements Backend {
  async toutCharger() {
    if (!(await getMeta<boolean>("migration-ancienne-app"))) {
      try { await migrerAncienneApp(this); } catch { /* rien à récupérer */ }
      await setMeta("migration-ancienne-app", true);
    }
    const [clients, activites] = await Promise.all([tous<Client>("clients"), tous<Activite>("activites")]);
    clients.sort((a, b) => b.date_ajout.localeCompare(a.date_ajout));
    activites.sort((a, b) => b.date.localeCompare(a.date));
    return { clients, activites };
  }
  async ajouterClient(c: Partial<Client>) {
    const now = maintenant();
    const row = { societe: "", telephone: "", whatsapp: "", email: "", ville: "", type_projet: "", statut: "Nouveau", dernier_contact: null, prochaine_relance: null, relance_note: "", date_ajout: now, ...c, id: uid(), updated_at: now } as Client;
    if (!row.nom?.trim()) throw new Error("Le nom est obligatoire.");
    await ecrire("clients", row); return row;
  }
  async modifierClient(id: string, patch: Partial<Client>) {
    const c = await lire<Client>("clients", id); if (!c) throw new Error("Client introuvable.");
    const row = { ...c, ...patch, id, updated_at: maintenant() }; await ecrire("clients", row); return row;
  }
  async supprimerClient(id: string) {
    await tx(["clients", "activites"], "readwrite", t => {
      t.objectStore("clients").delete(id);
      const req = t.objectStore("activites").index("client_id").openCursor(IDBKeyRange.only(id));
      req.onsuccess = () => { const cur = req.result; if (cur) { cur.delete(); cur.continue(); } };
    });
  }
  async ajouterActivite(a: ActiviteInput) {
    const row = { ...a, id: uid(), updated_at: maintenant() } as Activite; await ecrire("activites", row); return row;
  }
  async modifierActivite(id: string, patch: Partial<Activite>) {
    const a = await lire<Activite>("activites", id); if (!a) throw new Error("Note introuvable.");
    const row = { ...a, ...patch, id, updated_at: maintenant() }; await ecrire("activites", row); return row;
  }
  async supprimerActivite(id: string) { await tx(["activites"], "readwrite", t => { t.objectStore("activites").delete(id); }); }
  async remplacerTout(d: Donnees) {
    await tx(["clients", "activites"], "readwrite", t => {
      const c = t.objectStore("clients"), a = t.objectStore("activites");
      c.clear(); a.clear(); d.clients.forEach(x => c.put(x)); d.activites.forEach(x => a.put(x));
    });
  }
}

let instance: Backend | null = null;
export function backend(): Backend { return instance ??= new LocalBackend(); }

/* ---------- Sauvegarde (fichier) ---------- */
export const FORMAT_SAUVEGARDE = "aplacados-clients";

export function fichierSauvegarde(d: Donnees): string {
  return JSON.stringify({ format: FORMAT_SAUVEGARDE, version: 1, cree: maintenant(), clients: d.clients, activites: d.activites });
}

/* Lit une sauvegarde de cette app, ou une sauvegarde de l'ancienne app Aplacados. */
export function lireSauvegarde(texte: string): Donnees {
  let o: Record<string, unknown>;
  try { o = JSON.parse(texte); } catch { throw new Error("Ce fichier n'est pas une sauvegarde valide."); }
  if (o && o.format === FORMAT_SAUVEGARDE && Array.isArray(o.clients) && Array.isArray(o.activites)) {
    const clients = (o.clients as Client[]).filter(c => c && c.id && c.nom);
    const ids = new Set(clients.map(c => c.id));
    return { clients, activites: (o.activites as Activite[]).filter(a => a && a.id && ids.has(a.client_id)) };
  }
  if (o && Array.isArray(o.clients)) return convertirAncienne(o.clients as AncienClient[], (o.rappels as AncienRappel[]) || []);
  throw new Error("Ce fichier n'est pas une sauvegarde APLACADOS.");
}

/* ---------- Reprise des clients de l'ancienne app ---------- */
interface AncienClient { id: string; nom?: string; tel?: string; ville?: string; adresse?: string; notes?: string; statut?: string; cree?: string; maj?: string;
  historique?: { d: string; t: string }[]; demandes?: { produit?: string; couleur?: string; quantite?: string | number; unite?: string }[] }
interface AncienRappel { clientId: string; quand: string; note?: string; fait?: boolean }

const STATUT_ANCIEN: Record<string, Statut> = { "Nouveau": "Nouveau", "Attente fournisseur": "En discussion", "Devis envoyé": "En discussion", "Vendu": "Client gagné", "Annulé": "Perdu" };

function convertirAncienne(anciens: AncienClient[], rappels: AncienRappel[]): Donnees {
  const clients: Client[] = [], activites: Activite[] = [];
  for (const a of anciens) {
    if (!a || !a.id || !a.nom?.trim()) continue;
    const cree = a.cree || a.maj || maintenant();
    const r = rappels.filter(x => x.clientId === a.id && !x.fait).sort((x, y) => x.quand.localeCompare(y.quand))[0];
    const projet = (a.demandes || []).map(d => d.produit).filter(Boolean).join(", ");
    const hist = a.historique || [];
    clients.push({
      id: a.id, nom: a.nom.trim(), societe: "", telephone: a.tel || "", whatsapp: a.tel || "", email: "", ville: a.ville || "",
      type_projet: projet.slice(0, 120), statut: STATUT_ANCIEN[a.statut || ""] || (STATUTS.includes(a.statut as Statut) ? a.statut as Statut : "Nouveau"),
      date_ajout: cree, dernier_contact: hist.length ? hist[0].d : null, prochaine_relance: r ? r.quand : null, relance_note: r?.note || "", updated_at: a.maj || cree,
    });
    const note = [a.notes, a.adresse ? "Adresse : " + a.adresse : "", ...(a.demandes || []).map(d => "Demande : " + [d.produit, d.couleur, d.quantite ? `${d.quantite} ${d.unite || ""}` : ""].filter(Boolean).join(" · "))]
      .filter(Boolean).join("\n");
    if (note.trim()) activites.push({ id: uid(), client_id: a.id, type: "note", contenu: note.trim(), date: cree });
    for (const h of hist) if (h && h.d && h.t) activites.push({ id: uid(), client_id: a.id, type: "systeme", contenu: h.t, date: h.d });
  }
  return { clients, activites };
}

async function migrerAncienneApp(b: LocalBackend) {
  const deja = await tous<Client>("clients"); if (deja.length) return;
  const idb = indexedDB as IDBFactory & { databases?: () => Promise<{ name?: string }[]> };
  if (idb.databases && !(await idb.databases()).some(d => d.name === "aplacados-commercial")) return;
  const ancienne = await new Promise<IDBDatabase>((res, rej) => { const r = indexedDB.open("aplacados-commercial"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  try {
    if (!ancienne.objectStoreNames.contains("clients")) return;
    const lireTout = <T,>(s: string) => new Promise<T[]>((res) => {
      if (!ancienne.objectStoreNames.contains(s)) return res([]);
      const q = ancienne.transaction(s, "readonly").objectStore(s).getAll(); q.onsuccess = () => res(q.result as T[]); q.onerror = () => res([]);
    });
    const d = convertirAncienne(await lireTout<AncienClient>("clients"), await lireTout<AncienRappel>("rappels"));
    if (d.clients.length) await b.remplacerTout(d);
  } finally { ancienne.close(); }
}
