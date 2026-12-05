import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Activite, ActiviteInput, Changement, Client } from "./types";

/* Accès aux données : Supabase (base PostgreSQL + temps réel), sans mot de passe. */
export interface Backend {
  toutCharger(): Promise<{ clients: Client[]; activites: Activite[] }>;
  ajouterClient(c: Partial<Client>): Promise<Client>;
  modifierClient(id: string, patch: Partial<Client>): Promise<Client>;
  supprimerClient(id: string): Promise<void>;
  ajouterActivite(a: ActiviteInput): Promise<Activite>;
  modifierActivite(id: string, patch: Partial<Activite>): Promise<Activite>;
  supprimerActivite(id: string): Promise<void>;
  ecouter(cb: (c: Changement) => void): () => void;
}

export interface Config { url: string; cle: string }
const CLE_CONFIG = "aplacados-config";

/* La clé de la base n'est jamais dans le code publié : elle est saisie une fois et gardée sur l'appareil. */
export function lireConfig(): Config | null {
  if (typeof window === "undefined") return null;
  try { const c = JSON.parse(localStorage.getItem(CLE_CONFIG) || "null"); return c && c.url && c.cle ? c : null; } catch { return null; }
}
export function enregistrerConfig(c: Config | null) {
  if (c) localStorage.setItem(CLE_CONFIG, JSON.stringify(c)); else localStorage.removeItem(CLE_CONFIG);
}

function traduireErreur(e: unknown): Error {
  const m = (e as { message?: string })?.message || String(e);
  if (/failed to fetch|network|load failed/i.test(m)) return new Error("Pas de connexion internet. Réessayez.");
  if (/invalid api key|jwt|no api key/i.test(m)) return new Error("Clé de la base invalide. Vérifiez-la dans Réglages.");
  if (/relation .* does not exist|could not find the table/i.test(m)) return new Error("La base est vide : exécutez d'abord schema.sql dans Supabase › SQL Editor.");
  if (/row-level security|permission denied/i.test(m)) return new Error("Accès refusé par la base : exécutez à nouveau schema.sql dans Supabase.");
  return new Error(m);
}

class SupabaseBackend implements Backend {
  sb: SupabaseClient;
  constructor(cfg: Config) {
    this.sb = createClient(cfg.url, cfg.cle, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  async toutCharger() {
    const [c, a] = await Promise.all([
      this.sb.from("clients").select("*").order("date_ajout", { ascending: false }),
      this.sb.from("activites").select("*").order("date", { ascending: false }).limit(10000),
    ]);
    if (c.error) throw traduireErreur(c.error);
    if (a.error) throw traduireErreur(a.error);
    return { clients: c.data as Client[], activites: a.data as Activite[] };
  }
  async ajouterClient(c: Partial<Client>) {
    const { data, error } = await this.sb.from("clients").insert(c).select().single();
    if (error) throw traduireErreur(error); return data as Client;
  }
  async modifierClient(id: string, patch: Partial<Client>) {
    const { data, error } = await this.sb.from("clients").update(patch).eq("id", id).select().single();
    if (error) throw traduireErreur(error); return data as Client;
  }
  async supprimerClient(id: string) {
    const { error } = await this.sb.from("clients").delete().eq("id", id);
    if (error) throw traduireErreur(error);
  }
  async ajouterActivite(a: ActiviteInput) {
    const { data, error } = await this.sb.from("activites").insert(a).select().single();
    if (error) throw traduireErreur(error); return data as Activite;
  }
  async modifierActivite(id: string, patch: Partial<Activite>) {
    const { data, error } = await this.sb.from("activites").update(patch).eq("id", id).select().single();
    if (error) throw traduireErreur(error); return data as Activite;
  }
  async supprimerActivite(id: string) {
    const { error } = await this.sb.from("activites").delete().eq("id", id);
    if (error) throw traduireErreur(error);
  }
  ecouter(cb: (c: Changement) => void) {
    const canal = this.sb.channel("aplacados-sync")
      .on("postgres_changes", { event: "*", schema: "public", table: "clients" }, p => {
        if (p.eventType === "DELETE") cb({ table: "clients", type: "delete", id: (p.old as { id: string }).id });
        else cb({ table: "clients", type: "upsert", row: p.new as Client });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "activites" }, p => {
        if (p.eventType === "DELETE") cb({ table: "activites", type: "delete", id: (p.old as { id: string }).id });
        else cb({ table: "activites", type: "upsert", row: p.new as Activite });
      })
      .subscribe();
    return () => { this.sb.removeChannel(canal); };
  }
}

/* Mode démonstration (tests uniquement, activé par NEXT_PUBLIC_DEMO=1 à la compilation). */
class DemoBackend implements Backend {
  private cle = "aplacados-demo-db";
  private db(): { clients: Client[]; activites: Activite[] } {
    try { return JSON.parse(localStorage.getItem(this.cle) || "") } catch { return { clients: [], activites: [] }; }
  }
  private save(d: ReturnType<DemoBackend["db"]>) { localStorage.setItem(this.cle, JSON.stringify(d)); }
  private lent<T>(v: T) { return new Promise<T>(r => setTimeout(() => r(v), 60)); }
  async toutCharger() { return this.lent(this.db()); }
  async ajouterClient(c: Partial<Client>) {
    const d = this.db(), now = new Date().toISOString();
    const row = { societe: "", telephone: "", whatsapp: "", email: "", ville: "", type_projet: "", statut: "Nouveau", dernier_contact: null, prochaine_relance: null, relance_note: "", date_ajout: now, ...c, id: crypto.randomUUID(), updated_at: now } as Client;
    d.clients.unshift(row); this.save(d); return this.lent(row);
  }
  async modifierClient(id: string, patch: Partial<Client>) {
    const d = this.db(), i = d.clients.findIndex(c => c.id === id);
    d.clients[i] = { ...d.clients[i], ...patch, updated_at: new Date().toISOString() }; this.save(d); return this.lent(d.clients[i]);
  }
  async supprimerClient(id: string) {
    const d = this.db(); d.clients = d.clients.filter(c => c.id !== id); d.activites = d.activites.filter(a => a.client_id !== id); this.save(d); await this.lent(null);
  }
  async ajouterActivite(a: ActiviteInput) {
    const d = this.db(), row = { ...a, id: crypto.randomUUID(), updated_at: new Date().toISOString() } as Activite;
    d.activites.unshift(row); this.save(d); return this.lent(row);
  }
  async modifierActivite(id: string, patch: Partial<Activite>) {
    const d = this.db(), i = d.activites.findIndex(a => a.id === id);
    d.activites[i] = { ...d.activites[i], ...patch }; this.save(d); return this.lent(d.activites[i]);
  }
  async supprimerActivite(id: string) { const d = this.db(); d.activites = d.activites.filter(a => a.id !== id); this.save(d); await this.lent(null); }
  ecouter() { return () => {}; }
}

const DEMO = process.env.NEXT_PUBLIC_DEMO === "1";
let instance: Backend | null = null;
let instanceCle = "";
export function backend(): Backend | null {
  if (DEMO) return instance ??= new DemoBackend();
  const cfg = lireConfig();
  if (!cfg) return null;
  const cle = cfg.url + "|" + cfg.cle;
  if (!instance || instanceCle !== cle) { instance = new SupabaseBackend(cfg); instanceCle = cle; }
  return instance;
}
export async function testerConfig(cfg: Config): Promise<void> {
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(cfg.url)) throw new Error("L'adresse doit ressembler à https://xxxx.supabase.co");
  if (cfg.cle.length < 20) throw new Error("La clé semble incomplète.");
  const sb = createClient(cfg.url, cfg.cle, { auth: { persistSession: false } });
  const { error } = await sb.from("clients").select("id").limit(1);
  if (error) throw traduireErreur(error);
}
