/* Scan d'une carte de visite : QR code (vCard) ou lecture du texte (OCR), entièrement sur l'appareil. */
import { BASE } from "./utils";

export interface InfosScan { nom?: string; societe?: string; telephone?: string; whatsapp?: string; email?: string; ville?: string; texte: string }

const VILLES = ["Oujda", "Casablanca", "Rabat", "Salé", "Témara", "Kénitra", "Fès", "Meknès", "Tanger", "Tétouan", "Marrakech", "Agadir", "Nador", "Berkane",
  "Taourirt", "Guercif", "Taza", "Al Hoceima", "Saïdia", "Jerada", "Figuig", "Bouarfa", "El Jadida", "Safi", "Essaouira", "Béni Mellal", "Khouribga",
  "Settat", "Mohammedia", "Errachidia", "Ouarzazate", "Laâyoune", "Dakhla", "Larache", "Ifrane", "Khénifra", "Tiznit", "Guelmim", "Midelt", "Zaio", "Ahfir"];

const sansAccent = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/* Photo → image réduite (plus rapide et plus fiable à lire) */
async function charger(f: File): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(f).catch(async () => {
    const img = new Image(); img.src = URL.createObjectURL(f); await img.decode(); return img;
  });
  const max = 1800, r = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const cv = document.createElement("canvas"); cv.width = Math.round(bmp.width * r); cv.height = Math.round(bmp.height * r);
  cv.getContext("2d", { willReadFrequently: true })!.drawImage(bmp, 0, 0, cv.width, cv.height);
  return cv;
}

async function lireQR(cv: HTMLCanvasElement): Promise<string | null> {
  const jsQR = (await import("jsqr")).default;
  const d = cv.getContext("2d")!.getImageData(0, 0, cv.width, cv.height);
  return jsQR(d.data, d.width, d.height)?.data || null;
}

async function lireTexte(cv: HTMLCanvasElement, progres: (p: number) => void): Promise<string> {
  const { createWorker } = await import("tesseract.js");
  const ocr = `${location.origin}${BASE}/ocr`;
  const w = await createWorker("fra", 1, {
    workerPath: `${ocr}/worker.min.js`, corePath: ocr, langPath: ocr, gzip: true, workerBlobURL: false,
    logger: (m: { status: string; progress: number }) => { if (m.status === "recognizing text") progres(m.progress); },
  });
  try { return (await w.recognize(cv)).data.text; } finally { await w.terminate(); }
}

/* ---------- Analyse ---------- */
function telephones(texte: string): string[] {
  const res: string[] = [];
  const re = /(?:\+|00)?\s*212[\s.\-()]*0?\)?\s*[5-8](?:[\s.\-]*\d){8}|\b0[5-8](?:[\s.\-]*\d){8}\b/g;
  for (const m of texte.match(re) || []) {
    let d = m.replace(/[^\d]/g, "");
    if (d.startsWith("00")) d = d.slice(2);
    if (d.startsWith("212")) d = "0" + d.slice(3).replace(/^0/, "");
    const joli = d.replace(/^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/, "$1 $2 $3 $4 $5");
    if (!res.includes(joli)) res.push(joli);
  }
  return res;
}
const estMobile = (t: string) => /^0[67]/.test(t);

function trouverVille(texte: string): string | undefined {
  const t = sansAccent(texte);
  return VILLES.find(v => new RegExp(`\\b${sansAccent(v)}\\b`).test(t));
}

const MOTS_SOCIETE = /\b(sarl|s\.a\.r\.l|sa|au|ste|sté|société|societe|group|groupe|entreprise|ets|établissements|construction|immobili|btp|travaux|décor|deco|design|aménagement|architect|bureau|cabinet|agence|promotion|industrie|trading|services?|company|co\.)\b/i;
const MOTS_POSTE = /\b(directeur|directrice|gérant|gerante|gérante|manager|responsable|commercial|ingénieur|ingenieur|architecte|chef|ceo|président|technicien|conseill|assistant|chargé)\b/i;
const BRUIT = /@|www\.|https?:|\d{3}|tél|tel\b|fax|gsm|mob|adresse|rue|avenue|bd\b|boulevard|lot\b|n°|bp\b|e-?mail|site/i;

function analyser(texte: string): Omit<InfosScan, "texte"> {
  const lignes = texte.split(/\n+/).map(l => l.replace(/[|_~*«»"“”]+/g, " ").replace(/\s+/g, " ").trim()).filter(l => l.length > 1);
  const email = (texte.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/) || [])[0]?.toLowerCase();
  const tels = telephones(texte);
  const mobile = tels.find(estMobile);
  const telephone = mobile || tels[0];
  const societe = lignes.find(l => MOTS_SOCIETE.test(l) && !BRUIT.test(l) && !MOTS_POSTE.test(l));
  // Nom : civilité, ou ligne de 2 à 4 mots en lettres, sans chiffres ni mots de société/poste
  const civ = lignes.find(l => /^(m\.|mr\.?|mme\.?|mlle\.?|monsieur|madame|dr\.?)\s+\p{L}/iu.test(l));
  const nomProbable = lignes.find(l => {
    if (l === societe || BRUIT.test(l) || MOTS_SOCIETE.test(l) || MOTS_POSTE.test(l)) return false;
    const mots = l.split(" ");
    return mots.length >= 2 && mots.length <= 4 && mots.every(m => /^[\p{Lu}][\p{L}'\-.]+$/u.test(m) || /^\p{Lu}+$/u.test(m)) && l.length <= 40;
  });
  const nom = (civ || nomProbable)?.replace(/\b(\p{Lu})(\p{Lu}+)\b/gu, (_, a: string, b: string) => a + b.toLowerCase());
  return { nom, societe, telephone, whatsapp: mobile && telephone !== mobile ? mobile : undefined, email, ville: trouverVille(texte) };
}

/* vCard / MeCard / lien WhatsApp ou téléphone dans un QR code */
function analyserQR(q: string): Omit<InfosScan, "texte"> | null {
  if (/BEGIN:VCARD/i.test(q)) {
    const champ = (k: string) => (q.match(new RegExp(`^${k}(?:;[^:\\n]*)?:(.*)$`, "im")) || [])[1]?.trim();
    const n = champ("N")?.split(";"), fn = champ("FN");
    const tels = [...q.matchAll(/^TEL(?:;[^:\n]*)?:(.*)$/gim)].map(m => m[1].trim());
    const adr = champ("ADR")?.split(";").filter(Boolean).join(" ") || "";
    const t = telephones(tels.join("\n")), mobile = t.find(estMobile);
    return { nom: fn || (n ? [n[1], n[0]].filter(Boolean).join(" ") : undefined), societe: champ("ORG")?.split(";")[0],
      telephone: mobile || t[0] || tels[0], email: champ("EMAIL"), ville: trouverVille(adr) };
  }
  if (/^MECARD:/i.test(q)) {
    const champ = (k: string) => (q.match(new RegExp(`${k}:([^;]*)`, "i")) || [])[1]?.trim();
    const n = champ("N")?.split(",");
    return { nom: n ? [n[1], n[0]].filter(Boolean).join(" ") : undefined, telephone: telephones(champ("TEL") || "")[0] || champ("TEL"), email: champ("EMAIL"), ville: trouverVille(champ("ADR") || "") };
  }
  const wa = q.match(/wa\.me\/(\d+)|phone=(\d+)|^tel:([+\d\s]+)/i);
  if (wa) return { telephone: telephones("+" + (wa[1] || wa[2] || wa[3]).replace(/^\+/, ""))[0] };
  return null;
}

export async function scannerCarte(f: File, progres: (etape: string, p?: number) => void): Promise<InfosScan> {
  progres("Lecture de la photo…");
  const cv = await charger(f);
  const qr = await lireQR(cv).catch(() => null);
  if (qr) { const r = analyserQR(qr); if (r) return { ...r, texte: qr }; }
  progres("Lecture du texte…", 0);
  const texte = await lireTexte(cv, p => progres("Lecture du texte…", p));
  if (!texte.trim()) throw new Error("Aucun texte trouvé. Reprenez la photo bien à plat, avec plus de lumière.");
  return { ...analyser(texte), texte: texte.trim() };
}

/* Lecture d'un texte quelconque (document, papier, message…) pour une note. */
export async function scannerTexte(f: File, progres: (etape: string, p?: number) => void): Promise<string> {
  progres("Lecture de la photo…");
  const cv = await charger(f);
  progres("Lecture du texte…", 0);
  const brut = await lireTexte(cv, p => progres("Lecture du texte…", p));
  const texte = brut.replace(/-\n(?=\p{Ll})/gu, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n")
    .replace(/(\d\s*)m[?2](?![\p{L}\d])/gu, "$1m²").replace(/(\d\s*)m[?3]\b(?=\s*(?:de|d'))/gu, "$1m³").trim();
  if (!texte) throw new Error("Aucun texte trouvé. Reprenez la photo bien à plat, avec plus de lumière.");
  return texte;
}

/* Texte copié (WhatsApp, SMS, e-mail…) : nom, numéro, e-mail */
export function lireTexteColle(texte: string): Omit<InfosScan, "texte"> {
  const r = analyser(texte);
  if (!r.nom) {
    const l = texte.split(/\n+/).map(x => x.replace(/^[~\s]+|\s+$/g, "")).find(x => x.length > 1 && x.length <= 40 && !/\d{3}|@|https?:/.test(x));
    if (l) r.nom = l;
  }
  if (!r.telephone) { const d = texte.replace(/[^\d+]/g, ""); if (/^\+?\d{9,15}$/.test(d)) r.telephone = d; }
  return r;
}
/* Fiche contact .vcf (Contacts de l'iPhone, WhatsApp) */
export function lireVcf(texte: string): Omit<InfosScan, "texte"> | null { return analyserQR(texte); }

export { analyser as _analyser, analyserQR as _analyserQR };
