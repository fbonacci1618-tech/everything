import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Activite, ActiviteInput, Changement, Client, Utilisateur } from "./types";

/* Accès aux données. En production : Supabase (base PostgreSQL + authentification + temps réel). */
export interface Backend {
  session(): Promise<Utilisateur | null>;
  onAuth(cb: (u: Utilisateur | null, evenement: string) => void): () => void;
  connexion(email: string, motDePasse: string): Promise<void>;
  deconnexion(): Promise<void>;
  motDePasseOublie(email: string, retour: string): Promise<void>;
  nouveauMotDePasse(motDePasse: string): Promise<void>;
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

export function lireConfig(): Config | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, cle = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (url && cle) return { url, cle };
  if (typeof window === "undefined") return null;
  try { const c = JSON.parse(localStorage.getItem(CLE_CONFIG) || "null"); return c && c.url && c.cle ? c : null; } catch { return null; }
}
export const configModifiable = () => !(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
export function enregistrerConfig(c: Config | null) {
  if (c) localStorage.setItem(CLE_CONFIG, JSON.stringify(c)); else localStorage.removeItem(CLE_CONFIG);
}

function traduireErreur(e: unknown): Error {
  const m = (e as { message?: string })?.message || String(e);
  if (/invalid login credentials/i.test(m)) return new Error("E-mail ou mot de passe incorrect.");
  if (/email not confirmed/i.test(m)) return new Error("Adresse e-mail non confirmée. Vérifiez votre boîte mail.");
  if (/failed to fetch|network|load failed/i.test(m)) return new Error("Pas de connexion internet. Réessayez.");
  if (/jwt|token|not authorized|permission/i.test(m)) return new Error("Session expirée. Reconnectez-vous.");
  if (/rate limit/i.test(m)) return new Error("Trop de tentatives. Patientez quelques minutes.");
  return new Error(m);
}

class SupabaseBackend implements Backend {
  sb: SupabaseClient;
  constructor(cfg: Config) {
    this.sb = createClient(cfg.url, cfg.cle, { auth: { persistSession: true, autoRefreshToken: true, storageKey: "aplacados-auth", detectSessionInUrl: true } });
  }
  private u(user: { id: string; email?: string } | null | undefined): Utilisateur | null {
    return user ? { id: user.id, email: user.email || "" } : null;
  }
  async session() { const { data } = await this.sb.auth.getSession(); return this.u(data.session?.user); }
  onAuth(cb: (u: Utilisateur | null, e: string) => void) {
    const { data } = this.sb.auth.onAuthStateChange((evenement, s) => cb(this.u(s?.user), evenement));
    return () => data.subscription.unsubscribe();
  }
  async connexion(email: string, mdp: string) {
    const { error } = await this.sb.auth.signInWithPassword({ email: email.trim(), password: mdp });
    if (error) throw traduireErreur(error);
  }
  async deconnexion() { await this.sb.auth.signOut(); }
  async motDePasseOublie(email: string, retour: string) {
    const { error } = await this.sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: retour });
    if (error) throw traduireErreur(error);
  }
  async nouveauMotDePasse(mdp: string) {
    const { error } = await this.sb.auth.updateUser({ password: mdp });
    if (error) throw traduireErreur(error);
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
  private ecouteurs = new Set<(u: Utilisateur | null, e: string) => void>();
  private db(): { user: Utilisateur | null; clients: Client[]; activites: Activite[] } {
    try { return JSON.parse(localStorage.getItem(this.cle) || "") } catch { return { user: null, clients: [], activites: [] }; }
  }
  private save(d: ReturnType<DemoBackend["db"]>) { localStorage.setItem(this.cle, JSON.stringify(d)); }
  private id() { return crypto.randomUUID(); }
  private lent<T>(v: T) { return new Promise<T>(r => setTimeout(() => r(v), 60)); }
  async session() { return this.db().user; }
  onAuth(cb: (u: Utilisateur | null, e: string) => void) { this.ecouteurs.add(cb); return () => { this.ecouteurs.delete(cb); }; }
  async connexion(email: string, mdp: string) {
    if (mdp !== "demo1234") throw new Error("E-mail ou mot de passe incorrect.");
    const d = this.db(); d.user = { id: "demo", email }; this.save(d); this.ecouteurs.forEach(f => f(d.user, "SIGNED_IN"));
  }
  async deconnexion() { const d = this.db(); d.user = null; this.save(d); this.ecouteurs.forEach(f => f(null, "SIGNED_OUT")); }
  async motDePasseOublie() { await this.lent(null); }
  async nouveauMotDePasse() { await this.lent(null); }
  async toutCharger() { const d = this.db(); return this.lent({ clients: d.clients, activites: d.activites }); }
  async ajouterClient(c: Partial<Client>) {
    const d = this.db(), now = new Date().toISOString();
    const row = { societe: "", telephone: "", whatsapp: "", email: "", ville: "", type_projet: "", statut: "Nouveau", dernier_contact: null, prochaine_relance: null, relance_note: "", date_ajout: now, ...c, id: this.id(), user_id: "demo", updated_at: now } as Client;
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
    const d = this.db(), row = { ...a, id: this.id(), user_id: "demo", updated_at: new Date().toISOString() } as Activite;
    d.activites.unshift(row); this.save(d); return this.lent(row);
  }
  async modifierActivite(id: string, patch: Partial<Activite>) {
    const d = this.db(), i = d.activites.findIndex(a => a.id === id);
    d.activites[i] = { ...d.activites[i], ...patch }; this.save(d); return this.lent(d.activites[i]);
  }
  async supprimerActivite(id: string) { const d = this.db(); d.activites = d.activites.filter(a => a.id !== id); this.save(d); await this.lent(null); }
  ecouter() { return () => {}; }
}

let instance: Backend | null = null;
let instanceCle = "";
export function backend(): Backend | null {
  if (process.env.NEXT_PUBLIC_DEMO === "1") return instance ??= new DemoBackend();
  const cfg = lireConfig();
  if (!cfg) return null;
  const cle = cfg.url + "|" + cfg.cle;
  if (!instance || instanceCle !== cle) { instance = new SupabaseBackend(cfg); instanceCle = cle; }
  return instance;
}
export async function testerConfig(cfg: Config): Promise<void> {
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(cfg.url.trim())) throw new Error("L'adresse doit ressembler à https://xxxx.supabase.co");
  const sb = createClient(cfg.url.trim(), cfg.cle.trim(), { auth: { persistSession: false } });
  const { error } = await sb.from("clients").select("id", { head: true, count: "exact" }).limit(1);
  if (error && !/permission|jwt|rls/i.test(error.message)) {
    if (/relation .* does not exist|could not find the table/i.test(error.message)) throw new Error("La base est vide : collez d'abord le fichier schema.sql dans Supabase › SQL Editor.");
    throw traduireErreur(error);
  }
}
