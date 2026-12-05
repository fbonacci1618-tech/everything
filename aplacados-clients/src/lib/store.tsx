"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { backend, lireConfig } from "./backend";
import type { Activite, ActiviteInput, Changement, Client, ClientInput, Statut, TypeActivite, Utilisateur } from "./types";
import { aRelancer, quand, TYPES_CONTACT } from "./utils";

type Etat = "config" | "chargement" | "connexion" | "recuperation" | "pret";

interface Toast { id: number; texte: string; type: "ok" | "erreur" }
export interface FeuilleNote { clientId: string; note?: Activite; type?: TypeActivite }

interface Store {
  etat: Etat;
  user: Utilisateur | null;
  clients: Client[];
  activites: Activite[];
  enLigne: boolean;
  synchro: boolean;
  recharger: () => Promise<void>;
  reconfigurer: () => void;
  // clients
  ajouterClient: (c: ClientInput) => Promise<Client>;
  modifierClient: (id: string, patch: Partial<Client>, journal?: string) => Promise<void>;
  changerStatut: (id: string, s: Statut) => Promise<void>;
  supprimerClient: (id: string) => Promise<void>;
  // notes et activités
  ajouterActivite: (a: ActiviteInput) => Promise<void>;
  modifierActivite: (id: string, patch: Partial<Activite>) => Promise<void>;
  supprimerActivite: (id: string) => Promise<void>;
  // relances
  planifierRelance: (id: string, date: string, note: string) => Promise<void>;
  relanceFaite: (id: string, compteRendu: string) => Promise<void>;
  // interface
  toast: (texte: string, type?: "ok" | "erreur") => void;
  toasts: Toast[];
  formClient: { ouvert: boolean; client?: Client };
  ouvrirFormClient: (c?: Client) => void;
  fermerFormClient: () => void;
  feuilleNote: FeuilleNote | null;
  ouvrirNote: (f: FeuilleNote) => void;
  fermerNote: () => void;
  noterContact: (clientId: string, type: TypeActivite) => void;
}

const Ctx = createContext<Store | null>(null);
export const useStore = () => { const s = useContext(Ctx); if (!s) throw new Error("Store manquant"); return s; };

const CLE_CACHE = (uid: string) => `aplacados-cache-${uid}`;
const CLE_CONTACT = "aplacados-contact-en-cours";

function fusionner<T extends { id: string }>(liste: T[], row: T): T[] {
  const i = liste.findIndex(x => x.id === row.id);
  if (i < 0) return [row, ...liste];
  const copie = liste.slice(); copie[i] = { ...copie[i], ...row }; return copie;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [etat, setEtat] = useState<Etat>("chargement");
  const [user, setUser] = useState<Utilisateur | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [activites, setActivites] = useState<Activite[]>([]);
  const [enLigne, setEnLigne] = useState(true);
  const [synchro, setSynchro] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [formClient, setFormClient] = useState<{ ouvert: boolean; client?: Client }>({ ouvert: false });
  const [feuilleNote, setFeuilleNote] = useState<FeuilleNote | null>(null);
  const userRef = useRef<Utilisateur | null>(null);
  const [version, setVersion] = useState(0);

  const toast = useCallback((texte: string, type: "ok" | "erreur" = "ok") => {
    const id = Date.now() + Math.random();
    setToasts(t => [...t, { id, texte, type }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), type === "erreur" ? 4500 : 2600);
  }, []);

  const recharger = useCallback(async () => {
    const b = backend(); if (!b || !userRef.current) return;
    setSynchro(true);
    try {
      const d = await b.toutCharger();
      setClients(d.clients); setActivites(d.activites); setEnLigne(true);
      try { localStorage.setItem(CLE_CACHE(userRef.current.id), JSON.stringify({ ...d, le: Date.now() })); } catch { /* espace plein */ }
    } catch (e) {
      setEnLigne(false);
      toast((e as Error).message, "erreur");
    } finally { setSynchro(false); }
  }, [toast]);

  // Authentification
  useEffect(() => {
    const b = backend();
    if (!b || (!lireConfig() && process.env.NEXT_PUBLIC_DEMO !== "1")) { setEtat("config"); return; }
    let actif = true;
    const appliquer = (u: Utilisateur | null) => {
      userRef.current = u; setUser(u);
      if (!u) { setClients([]); setActivites([]); setEtat("connexion"); return; }
      try {
        const c = JSON.parse(localStorage.getItem(CLE_CACHE(u.id)) || "null");
        if (c) { setClients(c.clients); setActivites(c.activites); }
      } catch { /* cache illisible */ }
      setEtat("pret");
    };
    b.session().then(u => { if (actif) { appliquer(u); if (u) recharger(); } }).catch(() => actif && setEtat("connexion"));
    const stop = b.onAuth((u, evenement) => {
      if (!actif) return;
      if (evenement === "PASSWORD_RECOVERY") { userRef.current = u; setUser(u); setEtat("recuperation"); return; }
      if (evenement === "USER_UPDATED") { appliquer(u); if (u) recharger(); return; }
      if (evenement === "TOKEN_REFRESHED" || evenement === "INITIAL_SESSION") return;
      if (u?.id === userRef.current?.id) return;
      appliquer(u);
      if (u) recharger();
    });
    return () => { actif = false; stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  // Synchronisation en temps réel + au retour dans l'app
  useEffect(() => {
    const b = backend(); if (!b || etat !== "pret") return;
    const stop = b.ecouter((c: Changement) => {
      if (c.table === "clients") setClients(l => c.type === "delete" ? l.filter(x => x.id !== c.id) : fusionner(l, c.row));
      else { setActivites(l => c.type === "delete" ? l.filter(x => x.id !== c.id) : fusionner(l, c.row)); }
    });
    const auRetour = () => { if (!document.hidden) recharger(); };
    const enLigneOk = () => { setEnLigne(true); recharger(); };
    const horsLigne = () => setEnLigne(false);
    document.addEventListener("visibilitychange", auRetour);
    window.addEventListener("online", enLigneOk); window.addEventListener("offline", horsLigne);
    setEnLigne(navigator.onLine);
    return () => { stop(); document.removeEventListener("visibilitychange", auRetour); window.removeEventListener("online", enLigneOk); window.removeEventListener("offline", horsLigne); };
  }, [etat, recharger]);

  // Sauvegarde du cache local à chaque changement
  useEffect(() => {
    if (etat !== "pret" || !user) return;
    const t = setTimeout(() => { try { localStorage.setItem(CLE_CACHE(user.id), JSON.stringify({ clients, activites, le: Date.now() })); } catch { /* plein */ } }, 400);
    return () => clearTimeout(t);
  }, [clients, activites, etat, user]);

  // Pastille sur l'icône de l'app (relances du jour et en retard)
  useEffect(() => {
    const n = clients.filter(aRelancer).length;
    const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    if (n && nav.setAppBadge) nav.setAppBadge(n).catch(() => {}); else if (nav.clearAppBadge) nav.clearAppBadge().catch(() => {});
  }, [clients]);

  // Notification quand une relance arrive (app ouverte ou en arrière-plan récent)
  const deja = useRef(new Set<string>());
  useEffect(() => {
    if (etat !== "pret") return;
    const verifier = () => {
      const maintenant = Date.now();
      for (const c of clients) {
        if (!c.prochaine_relance) continue;
        const t = new Date(c.prochaine_relance).getTime(), cle = c.id + c.prochaine_relance;
        if (t <= maintenant && maintenant - t < 5 * 60000 && !deja.current.has(cle)) {
          deja.current.add(cle);
          const texte = `Relance : ${c.nom}${c.relance_note ? " – " + c.relance_note : ""}`;
          toast("⏰ " + texte);
          if ("Notification" in window && Notification.permission === "granted")
            navigator.serviceWorker?.getRegistration().then(r => r?.showNotification("APLACADOS CLIENTS", { body: texte, icon: (process.env.NEXT_PUBLIC_BASE_PATH || "") + "/icon-192.png", tag: cle })).catch(() => {});
        }
      }
    };
    verifier();
    const i = setInterval(verifier, 30000);
    return () => clearInterval(i);
  }, [clients, etat, toast]);

  const garde = useCallback(async <T,>(f: () => Promise<T>): Promise<T> => {
    try { return await f(); } catch (e) { toast((e as Error).message || "Une erreur est survenue.", "erreur"); throw e; }
  }, [toast]);

  const journal = useCallback(async (clientId: string, type: TypeActivite, contenu: string) => {
    const b = backend()!;
    const a = await b.ajouterActivite({ client_id: clientId, type, contenu, date: new Date().toISOString() });
    setActivites(l => fusionner(l, a));
  }, []);

  const ajouterClient = useCallback((c: ClientInput) => garde(async () => {
    const b = backend()!;
    const row = await b.ajouterClient(c);
    setClients(l => fusionner(l, row));
    await journal(row.id, "systeme", "Client ajouté" + (row.prochaine_relance ? ` · relance prévue ${quand(row.prochaine_relance)}` : ""));
    return row;
  }), [garde, journal]);

  const modifierClient = useCallback((id: string, patch: Partial<Client>, texte?: string) => garde(async () => {
    const row = await backend()!.modifierClient(id, patch);
    setClients(l => fusionner(l, row));
    if (texte) await journal(id, "systeme", texte);
  }), [garde, journal]);

  const changerStatut = useCallback(async (id: string, s: Statut) => {
    const c = clients.find(x => x.id === id); if (!c || c.statut === s) return;
    await modifierClient(id, { statut: s }, `Statut : ${c.statut} → ${s}`);
  }, [clients, modifierClient]);

  const supprimerClient = useCallback((id: string) => garde(async () => {
    await backend()!.supprimerClient(id);
    setClients(l => l.filter(x => x.id !== id)); setActivites(l => l.filter(a => a.client_id !== id));
  }), [garde]);

  const majDernierContact = useCallback(async (clientId: string, type: TypeActivite, date: string) => {
    if (!TYPES_CONTACT.includes(type)) return;
    const c = clients.find(x => x.id === clientId);
    if (c && (!c.dernier_contact || c.dernier_contact < date)) {
      const row = await backend()!.modifierClient(clientId, { dernier_contact: date });
      setClients(l => fusionner(l, row));
    }
  }, [clients]);

  const ajouterActivite = useCallback((a: ActiviteInput) => garde(async () => {
    const row = await backend()!.ajouterActivite(a);
    setActivites(l => fusionner(l, row));
    await majDernierContact(a.client_id, a.type, a.date);
  }), [garde, majDernierContact]);

  const modifierActivite = useCallback((id: string, patch: Partial<Activite>) => garde(async () => {
    const row = await backend()!.modifierActivite(id, patch);
    setActivites(l => fusionner(l, row));
    if (patch.type && patch.date) await majDernierContact(row.client_id, patch.type, patch.date);
  }), [garde, majDernierContact]);

  const supprimerActivite = useCallback((id: string) => garde(async () => {
    await backend()!.supprimerActivite(id);
    setActivites(l => l.filter(x => x.id !== id));
  }), [garde]);

  const planifierRelance = useCallback((id: string, date: string, note: string) =>
    modifierClient(id, { prochaine_relance: date, relance_note: note }, `Relance prévue ${quand(date)}${note ? " · " + note : ""}`), [modifierClient]);

  const relanceFaite = useCallback((id: string, compteRendu: string) => garde(async () => {
    const maintenant = new Date().toISOString();
    const row = await backend()!.modifierClient(id, { prochaine_relance: null, relance_note: "", dernier_contact: maintenant });
    setClients(l => fusionner(l, row));
    await journal(id, "relance", compteRendu ? `Relance effectuée · ${compteRendu}` : "Relance effectuée");
  }), [garde, journal]);

  // Après un appel / WhatsApp / e-mail : proposer d'écrire une note au retour dans l'app
  const noterContact = useCallback((clientId: string, type: TypeActivite) => {
    sessionStorage.setItem(CLE_CONTACT, JSON.stringify({ clientId, type, le: Date.now() }));
  }, []);
  useEffect(() => {
    const auRetour = () => {
      if (document.hidden) return;
      try {
        const p = JSON.parse(sessionStorage.getItem(CLE_CONTACT) || "null");
        if (p && Date.now() - p.le > 1500 && Date.now() - p.le < 3 * 3600000) { sessionStorage.removeItem(CLE_CONTACT); setFeuilleNote({ clientId: p.clientId, type: p.type }); }
      } catch { /* rien */ }
    };
    document.addEventListener("visibilitychange", auRetour);
    return () => document.removeEventListener("visibilitychange", auRetour);
  }, []);

  const valeur = useMemo<Store>(() => ({
    etat, user, clients, activites, enLigne, synchro, recharger, reconfigurer: () => setVersion(v => v + 1),
    ajouterClient, modifierClient, changerStatut, supprimerClient, ajouterActivite, modifierActivite, supprimerActivite,
    planifierRelance, relanceFaite, toast, toasts,
    formClient, ouvrirFormClient: c => setFormClient({ ouvert: true, client: c }), fermerFormClient: () => setFormClient({ ouvert: false }),
    feuilleNote, ouvrirNote: f => setFeuilleNote(f), fermerNote: () => setFeuilleNote(null), noterContact,
  }), [etat, user, clients, activites, enLigne, synchro, recharger, ajouterClient, modifierClient, changerStatut, supprimerClient, ajouterActivite,
    modifierActivite, supprimerActivite, planifierRelance, relanceFaite, toast, toasts, formClient, feuilleNote, noterContact]);

  return <Ctx.Provider value={valeur}>{children}</Ctx.Provider>;
}
