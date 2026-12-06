import type { Activite, Client, Statut, TypeActivite } from "./types";

export const BASE = process.env.NEXT_PUBLIC_BASE_PATH || "";
export const JOUR = 86400000;

/* ---------- Dates ---------- */
const pad = (n: number) => String(n).padStart(2, "0");
export const debutJour = (d: Date | string | number) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime(); };
export const finJour = (d: Date | string | number) => debutJour(d) + JOUR - 1;
export const versInput = (d: Date | string) => { const x = new Date(d); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}T${pad(x.getHours())}:${pad(x.getMinutes())}`; };
export const depuisInput = (v: string) => { const d = new Date(v); return isNaN(d.getTime()) ? null : d.toISOString(); };
export const heure = (iso: string) => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
export const dateLongue = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
export const dateCourte = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });

export function quand(iso: string, avecHeure = true): string {
  const j = Math.round((debutJour(iso) - debutJour(Date.now())) / JOUR);
  const h = avecHeure ? " · " + heure(iso) : "";
  if (j === 0) return "Aujourd'hui" + h;
  if (j === 1) return "Demain" + h;
  if (j === -1) return "Hier" + h;
  if (j > 1 && j < 7) return new Date(iso).toLocaleDateString("fr-FR", { weekday: "long" }).replace(/^./, c => c.toUpperCase()) + h;
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", ...(new Date(iso).getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) }) + h;
}
export function ilYa(iso: string): string {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "à l'instant";
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
  const j = Math.floor(s / 86400);
  return j === 1 ? "hier" : j < 30 ? `il y a ${j} jours` : dateCourte(iso);
}

/* ---------- Relances ---------- */
export type EtatRelance = "retard" | "aujourdhui" | "avenir" | "aucune";
export function etatRelance(c: Client, maintenant = Date.now()): EtatRelance {
  if (!c.prochaine_relance) return "aucune";
  const t = new Date(c.prochaine_relance).getTime();
  if (t < debutJour(maintenant)) return "retard";
  if (t <= finJour(maintenant)) return "aujourdhui";
  return "avenir";
}
export const aRelancer = (c: Client) => { const e = etatRelance(c); return e === "retard" || e === "aujourdhui"; };

/* ---------- Statuts ---------- */
export const STATUT_STYLE: Record<Statut, { classe: string; point: string }> = {
  "Nouveau": { classe: "st-nouveau", point: "#3B82F6" },
  "Intéressé": { classe: "st-interesse", point: "#F59E0B" },
  "En discussion": { classe: "st-discussion", point: "#8B5CF6" },
  "Client gagné": { classe: "st-gagne", point: "#10B981" },
  "Perdu": { classe: "st-perdu", point: "#94A3B8" },
};

export const TYPES_ACTIVITE: Record<TypeActivite, { libelle: string; emoji: string }> = {
  note: { libelle: "Note", emoji: "📝" },
  appel: { libelle: "Appel", emoji: "📞" },
  whatsapp: { libelle: "WhatsApp", emoji: "💬" },
  rdv: { libelle: "Rendez-vous", emoji: "🤝" },
  email: { libelle: "E-mail", emoji: "✉️" },
  relance: { libelle: "Relance", emoji: "⏰" },
  systeme: { libelle: "Mise à jour", emoji: "•" },
};
export const TYPES_NOTE: TypeActivite[] = ["note", "appel", "whatsapp", "rdv", "email"];
export const TYPES_CONTACT: TypeActivite[] = ["appel", "whatsapp", "rdv", "email"];

export const TYPES_PROJET = ["Faux plafond", "Plafond acoustique", "Cloison", "Doublage", "Isolation", "Revêtement mural", "Protection murale", "Peinture", "Aménagement intérieur", "Autre"];

/* ---------- Contact ---------- */
export function numeroInternational(tel: string, indicatif = "212"): string {
  const d = String(tel || "").replace(/[^\d+]/g, "");
  if (!d) return "";
  if (d.startsWith("+")) return d.slice(1);
  if (d.startsWith("00")) return d.slice(2);
  if (d.startsWith("0")) return indicatif + d.slice(1);
  return d;
}
export const lienTel = (tel: string) => "tel:" + String(tel || "").replace(/[^\d+]/g, "");
/* WhatsApp : ouverture directe de l'application choisie dans Réglages (WhatsApp Business par défaut), jamais par wa.me. */
export type AppWhatsApp = "business" | "normal";
export const CLE_WHATSAPP = "aplacados-whatsapp";
export const appWhatsApp = (): AppWhatsApp => (typeof window !== "undefined" && localStorage.getItem(CLE_WHATSAPP) === "normal" ? "normal" : "business");
const SCHEMA_WA: Record<AppWhatsApp, string> = { business: "whatsapp-business://send", normal: "whatsapp://send" };
export const lienWhatsApp = (tel: string, texte?: string, app: AppWhatsApp = appWhatsApp()) =>
  SCHEMA_WA[app] + "?phone=" + numeroInternational(tel) + (texte ? "&text=" + encodeURIComponent(texte) : "");
/* Même conversation dans l'autre application WhatsApp (secours si la première n'est pas installée). */
export const autreWhatsApp = (lien: string) =>
  lien.startsWith(SCHEMA_WA.business) ? lien.replace(SCHEMA_WA.business, SCHEMA_WA.normal) : lien.replace(SCHEMA_WA.normal, SCHEMA_WA.business);
export const lienEmail = (email: string) => "mailto:" + email;
export const numeroWhatsApp = (c: Client) => c.whatsapp || c.telephone;

export const initiales = (nom: string) => nom.trim().split(/\s+/).filter(w => /^[\p{L}]/u.test(w)).slice(0, 2).map(w => w[0]).join("").toUpperCase() || "?";

export const normaliser = (s: string) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/* ---------- Calendrier iPhone (.ics) ---------- */
const icsDate = (d: Date) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;
const icsEsc = (s: string) => String(s || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
export function fichierIcs(c: Client, alerteMinutes = 60): string {
  const debut = new Date(c.prochaine_relance!), fin = new Date(debut.getTime() + 30 * 60000);
  const titre = `Relance : ${c.nom}${c.societe ? " (" + c.societe + ")" : ""}`;
  const desc = [c.relance_note, c.telephone && "Tél : " + c.telephone, c.type_projet && "Projet : " + c.type_projet, c.ville && "Ville : " + c.ville].filter(Boolean).join("\n");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//APLACADOS//CLIENTS//FR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT", `UID:${c.id}-${debut.getTime()}@aplacados-clients`, "DTSTAMP:" + icsDate(new Date()),
    "DTSTART:" + icsDate(debut), "DTEND:" + icsDate(fin), "SUMMARY:" + icsEsc(titre), "DESCRIPTION:" + icsEsc(desc),
    "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + icsEsc(titre), `TRIGGER:-PT${alerteMinutes}M`, "END:VALARM",
    "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + icsEsc(titre), "TRIGGER:PT0M", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
}
export function ouvrirIcs(c: Client) {
  const a = document.createElement("a");
  a.href = "data:text/calendar;charset=utf-8," + encodeURIComponent(fichierIcs(c));
  a.download = `relance-${normaliser(c.nom).replace(/[^a-z0-9]+/g, "-")}.ics`;
  document.body.appendChild(a); a.click(); a.remove();
}

/* ---------- Export Excel (CSV) ---------- */
export function csvClients(clients: Client[], activites: Activite[]): string {
  const cel = (v: unknown) => { const s = String(v ?? ""); return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const d = (iso: string | null) => iso ? new Date(iso).toLocaleString("fr-FR") : "";
  const lignes = [["Nom", "Société", "Téléphone", "WhatsApp", "E-mail", "Ville", "Type de projet", "Statut", "Date d'ajout", "Dernier contact", "Prochaine relance", "Note de relance", "Nombre de notes", "Dernière note"]];
  for (const c of [...clients].sort((a, b) => a.nom.localeCompare(b.nom, "fr"))) {
    const notes = activites.filter(a => a.client_id === c.id && a.type !== "systeme").sort((a, b) => b.date.localeCompare(a.date));
    lignes.push([c.nom, c.societe, c.telephone, c.whatsapp, c.email, c.ville, c.type_projet, c.statut, d(c.date_ajout), d(c.dernier_contact), d(c.prochaine_relance), c.relance_note, String(notes.length), notes[0]?.contenu || ""]);
  }
  return "\uFEFF" + lignes.map(l => l.map(cel).join(";")).join("\r\n");
}
export async function partagerFichier(nom: string, contenu: BlobPart, type: string): Promise<boolean> {
  const f = new File([contenu], nom, { type });
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  if (nav.canShare && nav.canShare({ files: [f] })) {
    try { await navigator.share({ files: [f] }); return true; } catch (e) { if ((e as Error).name === "AbortError") return false; }
  }
  const url = URL.createObjectURL(f), a = document.createElement("a");
  a.href = url; a.download = nom; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/* Vrai quand l'app est ouverte depuis l'icône de l'écran d'accueil (plein écran, sans les barres de Safari). */
export const estInstallee = () => typeof window !== "undefined" &&
  (matchMedia("(display-mode: standalone)").matches || matchMedia("(display-mode: fullscreen)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
