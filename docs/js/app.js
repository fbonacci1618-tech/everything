/* Aplacados Commercial : application locale, sans serveur de données. */
"use strict";

const VERSION = "1.2.1";
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const pad = n => String(n).padStart(2, "0");
const JOUR = 86400000;
const num = v => { const n = parseFloat(String(v ?? "").replace(/[\s\u202F\u00A0]/g, "").replace(",", ".")); return isFinite(n) ? n : 0; };

const STATUTS = ["Nouveau", "Attente fournisseur", "Devis envoyé", "Vendu", "Annulé"];
const ST_CLASS = { "Nouveau": "s-nouveau", "Attente fournisseur": "s-attente", "Devis envoyé": "s-devis", "Vendu": "s-vendu", "Annulé": "s-annule" };
const ALERTES = [[0, "À l'heure du rendez-vous"], [15, "15 minutes avant"], [30, "30 minutes avant"], [60, "1 heure avant"], [120, "2 heures avant"], [1440, "1 jour avant"]];
const UNITES = ["m²", "ml", "u", "forfait"];
const MODELES = [
  { t: "Premier contact", m: "Bonjour {prénom}, ici {commercial} d'Aplacados. Merci pour votre demande concernant {produit}. Quand puis-je vous appeler pour en discuter ?" },
  { t: "Relance devis", m: "Bonjour {prénom}, je reviens vers vous concernant notre devis pour {produit} ({montant}). Avez-vous pu en prendre connaissance ? Je reste disponible pour toute question.\n{commercial} – Aplacados" },
  { t: "Attente fournisseur", m: "Bonjour {prénom}, nous attendons le retour de notre fournisseur pour {produit}. Je vous recontacte dès que j'ai les informations.\n{commercial} – Aplacados" },
  { t: "Remerciement", m: "Bonjour {prénom}, merci pour votre confiance ! Nous vous contacterons très vite pour organiser les travaux.\n{commercial} – Aplacados" }
];
const DEFAULTS = { indicatif: "212", alerte: 60, icsMode: "A", theme: "auto", tva: 20, devise: "MAD", validite: 30, relanceJours: 3,
  compteurDevis: 0, commercial: { nom: "", tel: "", email: "" },
  entreprise: { nom: "APLACADOS SARL AU", adresse: "Rue Bani Marine Imm Laalaj\nEtage 2 Appt 15 - Oujda, Maroc", ice: "RC: 42547    ICE: 003463495000037", tel: "00212667804890", conditions: "" },
  modeles: MODELES };

const S = { clients: [], fournisseurs: [], rappels: [], settings: { ...DEFAULTS }, lastBackup: null, logo: null,
            filtre: { q: "", statut: "", ville: "" }, urls: [], nettoyage: null };

/* ---------- Dates et montants ---------- */
const debutJour = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime(); };
const versInput = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const heure = iso => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
const dateCourte = iso => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
function quandTexte(iso) {
  const j = Math.round((debutJour(iso) - debutJour(Date.now())) / JOUR);
  if (j === 0) return "Aujourd'hui " + heure(iso);
  if (j === 1) return "Demain " + heure(iso);
  if (j === -1) return "Hier " + heure(iso);
  return new Date(iso).toLocaleString("fr-FR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}
const joursDepuis = iso => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / JOUR));
const depuisTexte = iso => { const n = joursDepuis(iso); return n === 0 ? "aujourd'hui" : n === 1 ? "depuis 1 jour" : `depuis ${n} jours`; };
const tampon = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const argent = n => Number(n || 0).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " " + S.settings.devise;
const argentCourt = n => Number(n || 0).toLocaleString("fr-FR", { maximumFractionDigits: 0 }) + " " + S.settings.devise;
const fmtDuree = s => `${Math.floor(s / 60)}:${pad(s % 60)}`;

/* ---------- Téléphone, WhatsApp, cartes ---------- */
function numeroInter(tel) {
  let d = String(tel || "").replace(/[^\d+]/g, "");
  if (!d) return "";
  if (d.startsWith("+")) return d.slice(1);
  if (d.startsWith("00")) return d.slice(2);
  if (d.startsWith("0")) return S.settings.indicatif + d.slice(1);
  return d;
}
const telHref = tel => "tel:" + String(tel || "").replace(/[^\d+]/g, "");
const waHref = (tel, texte) => "https://wa.me/" + numeroInter(tel) + (texte ? "?text=" + encodeURIComponent(texte) : "");
function boutonsContact(tel, id, grand) {
  if (!tel) return "";
  const cls = grand ? "btn" : "ib";
  return `<a class="${cls} appel" href="${esc(telHref(tel))}" data-act="contact" data-type="Appel" data-id="${id || ""}">📞${grand ? " Appeler" : ""}</a>` +
         `<a class="${cls} wa" href="${esc(waHref(tel))}" target="_blank" rel="noopener" data-act="contact" data-type="WhatsApp" data-id="${id || ""}">💬${grand ? " WhatsApp" : ""}</a>`;
}
const adresseComplete = c => [c.adresse, c.ville].filter(Boolean).join(", ");

/* ---------- Données ---------- */
const demandeVide = () => ({ id: uid(), produit: "", couleur: "", dimensions: "", m2: "", fournisseurs: [], montant: null, lignes: [], cree: new Date().toISOString() });
/* Ancien format (une seule demande sur la fiche) → liste de demandes. */
function migrerClient(c) {
  if (Array.isArray(c.demandes)) return false;
  c.demandes = [];
  if (c.produit || c.couleur || c.dimensions || c.m2 || (c.fournisseurs || []).length)
    c.demandes.push({ ...demandeVide(), produit: c.produit || "", couleur: c.couleur || "", dimensions: c.dimensions || "", m2: c.m2 || "", fournisseurs: c.fournisseurs || [] });
  for (const k of ["produit", "couleur", "dimensions", "m2", "fournisseurs"]) delete c[k];
  if (c.statut === "Vendu" && !c.venduLe) c.venduLe = c.maj || c.cree;
  return true;
}
async function charger() {
  [S.clients, S.fournisseurs, S.rappels] = await Promise.all([DB.all("clients"), DB.all("fournisseurs"), DB.all("rappels")]);
  const st = await DB.getMeta("settings", {});
  S.settings = { ...DEFAULTS, ...st, commercial: { ...DEFAULTS.commercial, ...(st.commercial || {}) }, entreprise: { ...DEFAULTS.entreprise, ...(st.entreprise || {}) } };
  if (!Array.isArray(S.settings.modeles) || !S.settings.modeles.length) S.settings.modeles = MODELES;
  for (const k of ["nom", "adresse", "ice", "tel"]) if (!S.settings.entreprise[k]) S.settings.entreprise[k] = DEFAULTS.entreprise[k];
  if (S.settings.entreprise.conditions === "Acompte de 30 % à la commande. Solde à la fin des travaux.") S.settings.entreprise.conditions = "";
  if (S.settings.devise === "DH") S.settings.devise = "MAD";
  S.lastBackup = await DB.getMeta("lastBackup", null);
  for (const c of S.clients) if (migrerClient(c)) await DB.put("clients", c);
  for (const f of S.fournisseurs) if (!Array.isArray(f.tarifs)) f.tarifs = [];
}
const client = id => S.clients.find(c => c.id === id);
const fournisseur = id => S.fournisseurs.find(f => f.id === id);
const actif = c => c.statut !== "Vendu" && c.statut !== "Annulé";
const nonRepondus = () => S.clients.filter(c => !c.repondu && actif(c))
  .sort((a, b) => new Date(a.nonReponduDepuis || a.cree) - new Date(b.nonReponduDepuis || b.cree));
const rappelsDe = id => S.rappels.filter(r => r.clientId === id).sort((a, b) => new Date(a.quand) - new Date(b.quand));
const prochainRappel = id => rappelsDe(id).find(r => !r.fait);
const produitsDe = c => (c.demandes || []).map(d => d.produit).filter(Boolean).join(", ");
const montantClient = c => (c.demandes || []).reduce((t, d) => t + (Number(d.montant) || 0), 0);
const m2Client = c => (c.demandes || []).reduce((t, d) => t + num(d.m2), 0);

function historique(c, texte) { (c.historique = c.historique || []).unshift({ d: new Date().toISOString(), t: texte }); }
async function sauverClient(c) {
  c.maj = new Date().toISOString();
  await DB.put("clients", c);
  const i = S.clients.findIndex(x => x.id === c.id);
  if (i < 0) S.clients.push(c); else S.clients[i] = c;
}
async function sauverFournisseur(f) {
  f.maj = new Date().toISOString();
  await DB.put("fournisseurs", f);
  const i = S.fournisseurs.findIndex(x => x.id === f.id);
  if (i < 0) S.fournisseurs.push(f); else S.fournisseurs[i] = f;
}
async function sauverRappel(r) {
  await DB.put("rappels", r);
  const i = S.rappels.findIndex(x => x.id === r.id);
  if (i < 0) S.rappels.push(r); else S.rappels[i] = r;
}
const sauverReglages = () => DB.setMeta("settings", S.settings);
const aDesDonnees = () => S.clients.length + S.fournisseurs.length > 0;
const sauvegardeEnRetard = () => aDesDonnees() && (!S.lastBackup || Date.now() - S.lastBackup > 7 * JOUR);
async function changerStatut(c, v) {
  if (c.statut === v) return;
  historique(c, `Statut : ${c.statut} → ${v}`);
  c.statut = v;
  if (v === "Vendu") c.venduLe = new Date().toISOString();
  await sauverClient(c);
  if (v === "Devis envoyé") proposerRelance(c);
}

/* ---------- Thème clair / sombre ---------- */
const mqSombre = matchMedia("(prefers-color-scheme: dark)");
function appliquerTheme() {
  const t = S.settings.theme, sombre = t === "sombre" || (t === "auto" && mqSombre.matches);
  document.documentElement.classList.toggle("sombre", sombre);
  $('meta[name="theme-color"]').content = sombre ? "#0B1220" : "#75CDD7";
}
mqSombre.addEventListener && mqSombre.addEventListener("change", appliquerTheme);

/* ---------- Petits composants ---------- */
const badge = st => `<span class="badge ${ST_CLASS[st] || ""}">${esc(st)}</span>`;
const vide = t => `<div class="vide">${t}</div>`;
function toast(msg, ms = 2600) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("on");
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("on"), ms);
}
function bandeauSauvegarde() {
  if (!sauvegardeEnRetard()) return "";
  const txt = S.lastBackup ? `Dernière sauvegarde il y a ${joursDepuis(S.lastBackup)} jours.` : "Vous n'avez encore jamais fait de sauvegarde.";
  return `<div class="alerte-sauv" data-act="go" data-href="#/plus"><b>⚠️ Pensez à sauvegarder</b><br>${txt} Touchez ici.</div>`;
}
function carteClient(c) {
  const pr = prochainRappel(c.id);
  const retard = pr && new Date(pr.quand) < Date.now();
  const mt = montantClient(c);
  return `<div class="carte ${c.repondu ? "" : "nr"}" data-act="go" data-href="#/client/${c.id}">
    <div class="ci">
      <div class="cn">${esc(c.nom)}</div>
      <div class="cs">${esc([c.ville, produitsDe(c)].filter(Boolean).join(" · "))}</div>
      <div class="cb">${badge(c.statut)}${c.repondu ? "" : `<span class="badge rouge">Non répondu</span>`}${mt ? `<span class="badge">${esc(argentCourt(mt))}</span>` : ""}</div>
      ${pr ? `<div class="cr ${retard ? "retard" : ""}">⏰ ${esc(quandTexte(pr.quand))}</div>` : ""}
    </div>
    <div class="cact">${boutonsContact(c.tel, c.id)}</div>
  </div>`;
}
function ligneRappel(r) {
  const c = client(r.clientId); if (!c) return "";
  const retard = !r.fait && new Date(r.quand) < Date.now();
  return `<div class="carte rap ${retard ? "retard" : ""}" data-act="go" data-href="#/client/${c.id}">
    <div class="ci"><div class="cn">${esc(c.nom)}</div>
      <div class="cr ${retard ? "retard" : ""}">⏰ ${esc(quandTexte(r.quand))}</div>
      ${r.note ? `<div class="cs">${esc(r.note)}</div>` : ""}</div>
    <div class="cact">${boutonsContact(c.tel, c.id)}<button type="button" class="ib ok" data-act="rappelFait" data-id="${r.id}" aria-label="Fait">✓</button></div>
  </div>`;
}

/* ---------- Tableau de bord ---------- */
function statistiques() {
  const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); const m0 = d.getTime();
  const duMois = iso => iso && new Date(iso).getTime() >= m0;
  const vendusMois = S.clients.filter(c => c.statut === "Vendu" && duMois(c.venduLe || c.maj));
  const vendus = S.clients.filter(c => c.statut === "Vendu").length, annules = S.clients.filter(c => c.statut === "Annulé").length;
  const devis = S.clients.filter(c => c.statut === "Devis envoyé");
  return {
    mois: new Date().toLocaleDateString("fr-FR", { month: "long", year: "numeric" }),
    nouveaux: S.clients.filter(c => duMois(c.cree)).length,
    ventes: vendusMois.length, ca: vendusMois.reduce((t, c) => t + montantClient(c), 0), m2: vendusMois.reduce((t, c) => t + m2Client(c), 0),
    taux: vendus + annules ? Math.round(vendus / (vendus + annules) * 100) : null, vendus, annules,
    devis: devis.length, devisMontant: devis.reduce((t, c) => t + montantClient(c), 0)
  };
}
function tableauDeBord() {
  const s = statistiques();
  const tuile = (v, l, sous) => `<div class="tuile"><div class="t-v">${v}</div><div class="t-l">${l}</div>${sous ? `<div class="t-s">${sous}</div>` : ""}</div>`;
  return `<h2 class="sec">Tableau de bord · ${esc(s.mois)}</h2>
    <div class="tuiles">
      ${tuile(s.ventes, "Ventes", s.ca ? esc(argentCourt(s.ca)) : "")}
      ${tuile(s.nouveaux, "Nouveaux clients")}
      ${tuile(s.m2.toLocaleString("fr-FR", { maximumFractionDigits: 1 }) + " m²", "Surface vendue")}
      ${tuile(s.taux === null ? "–" : s.taux + " %", "Taux de réussite", `${s.vendus} vendus · ${s.annules} annulés`)}
      ${tuile(s.devis, "Devis en attente", s.devisMontant ? esc(argentCourt(s.devisMontant)) : "")}
    </div>`;
}

/* ---------- Écrans ---------- */
function ecranAujourdhui() {
  const now = Date.now(), d0 = debutJour(now), d1 = d0 + JOUR;
  const ouverts = S.rappels.filter(r => !r.fait && client(r.clientId)).sort((a, b) => new Date(a.quand) - new Date(b.quand));
  const retard = ouverts.filter(r => new Date(r.quand).getTime() < d0);
  const auj = ouverts.filter(r => { const t = new Date(r.quand).getTime(); return t >= d0 && t < d1; });
  const nr = nonRepondus();
  const date = new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  return `${bandeauSauvegarde()}
    <h1 class="titre">Aujourd'hui <small>${esc(date)}</small></h1>
    <button type="button" class="btn principal" data-act="nouveauClient">＋ Nouveau client</button>
    <h2 class="sec rouge-t">En retard <span class="nb">${retard.length}</span></h2>
    ${retard.length ? retard.map(ligneRappel).join("") : vide("Aucun rappel en retard 👍")}
    <h2 class="sec">Rappels du jour <span class="nb">${auj.length}</span></h2>
    ${auj.length ? auj.map(ligneRappel).join("") : vide("Aucun rappel aujourd'hui.")}
    <h2 class="sec rouge-t">Clients sans réponse <span class="nb">${nr.length}</span></h2>
    ${nr.length ? nr.slice(0, 5).map(carteClient).join("") + (nr.length > 5 ? `<button type="button" class="btn sec-btn" data-act="go" data-href="#/nonrepondus">Voir les ${nr.length} clients</button>` : "") : vide("Tous vos clients ont répondu.")}
    ${S.clients.length ? tableauDeBord() : ""}`;
}

function filtrerClients() {
  const { q, statut, ville } = S.filtre;
  const n = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const nq = n(q), nqTel = q.replace(/\D/g, "");
  return S.clients.filter(c => {
    if (statut === "__nr") { if (c.repondu || !actif(c)) return false; }
    else if (statut && c.statut !== statut) return false;
    if (ville && c.ville !== ville) return false;
    if (!q) return true;
    if (nqTel.length >= 3 && String(c.tel || "").replace(/\D/g, "").includes(nqTel)) return true;
    return [c.nom, c.ville, c.adresse, c.notes, ...(c.demandes || []).flatMap(d => [d.produit, d.couleur])].some(v => n(v).includes(nq));
  }).sort((a, b) => (b.maj || "").localeCompare(a.maj || ""));
}
function listeClients() {
  const l = filtrerClients();
  return `<div class="compte">${l.length} client${l.length > 1 ? "s" : ""}</div>` +
    (l.length ? l.map(carteClient).join("") : vide(S.clients.length ? "Aucun client ne correspond." : "Aucun client pour l'instant.<br>Touchez « Nouveau client » pour commencer."));
}
function ecranClients() {
  const f = S.filtre;
  const villes = [...new Set(S.clients.map(c => c.ville).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr"));
  const puce = (v, t) => `<button type="button" class="puce ${f.statut === v ? "on" : ""}" data-act="filtre" data-v="${esc(v)}">${t}</button>`;
  return `<h1 class="titre">Clients</h1>
    <button type="button" class="btn principal" data-act="nouveauClient">＋ Nouveau client</button>
    <input id="recherche" class="recherche" type="search" placeholder="🔍 Rechercher (nom, téléphone, ville…)" value="${esc(f.q)}" autocomplete="off">
    <div class="puces">${puce("", "Tous")}${puce("__nr", "Non répondus")}${STATUTS.map(s => puce(s, esc(s))).join("")}</div>
    ${villes.length ? `<select id="filtreVille" class="select-ville"><option value="">Toutes les villes</option>${villes.map(v => `<option ${v === f.ville ? "selected" : ""}>${esc(v)}</option>`).join("")}</select>` : ""}
    <div id="liste">${listeClients()}</div>`;
}

function blocDemande(c, d, i) {
  const fs = (d.fournisseurs || []).map(fournisseur).filter(Boolean);
  const info = (l, v) => v ? `<div class="info"><span>${l}</span><b>${esc(v)}</b></div>` : "";
  const videD = !d.produit && !d.couleur && !d.dimensions && !d.m2 && !fs.length && !d.montant;
  return `<div class="bloc demande">
    <div class="d-tete"><b>${esc(d.produit || "Demande " + (i + 1))}</b>${d.devisNum ? `<span class="badge s-devis">Devis ${esc(d.devisNum)}</span>` : ""}</div>
    ${info("Couleur", d.couleur)}${info("Dimensions", d.dimensions)}${info("Surface", d.m2 ? d.m2 + " m²" : "")}
    ${fs.length ? `<div class="info"><span>Fournisseurs</span><b>${fs.map(f => `<a href="#/fournisseur/${f.id}">${esc(f.nom)}</a>`).join(", ")}</b></div>` : ""}
    ${d.montant ? `<div class="info"><span>Montant TTC</span><b>${esc(argent(d.montant))}</b></div>` : ""}
    ${videD ? `<div class="cs">Aucun détail. Touchez « Modifier ».</div>` : ""}
    <div class="d-btns">
      <button type="button" class="btn-m gris2" data-act="modifDemande" data-id="${c.id}" data-d="${d.id}">✏️ Modifier</button>
      <button type="button" class="btn-m" data-act="devis" data-id="${c.id}" data-d="${d.id}">🧾 Devis PDF</button>
    </div>
  </div>`;
}

function ecranClient(id) {
  const c = client(id);
  if (!c) return `<button type="button" class="retour" data-act="go" data-href="#/clients">‹ Clients</button>${vide("Client introuvable.")}`;
  const rs = rappelsDe(id);
  const adr = adresseComplete(c);
  return `<button type="button" class="retour" data-act="retour">‹ Retour</button>
    <div class="fiche-tete">
      <h1 class="titre">${esc(c.nom)} <button type="button" class="lien" data-act="modifClient" data-id="${c.id}">Modifier</button></h1>
      <div class="cs">${esc([c.tel, c.ville].filter(Boolean).join(" · "))}</div>
    </div>
    <div class="duo">${c.tel ? boutonsContact(c.tel, c.id, true) : `<div class="vide">Pas de numéro de téléphone.</div>`}</div>
    ${c.tel ? `<button type="button" class="btn sec-btn" data-act="messages" data-id="${c.id}">✉️ Message WhatsApp prêt</button>` : ""}
    ${adr ? `<div class="cs adr">📍 ${esc(adr)}</div><div class="duo">
      <a class="btn sec-btn" href="https://maps.apple.com/?q=${encodeURIComponent(adr)}" target="_blank" rel="noopener">🗺️ Plans</a>
      <a class="btn sec-btn" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(adr)}" target="_blank" rel="noopener">📍 Google Maps</a></div>` : ""}

    <h2 class="sec">Réponse du client</h2>
    <div class="seg">
      <button type="button" class="${c.repondu ? "on vert" : ""}" data-act="repondu" data-id="${c.id}" data-v="1">✓ Répondu</button>
      <button type="button" class="${c.repondu ? "" : "on rouge"}" data-act="repondu" data-id="${c.id}" data-v="0">✗ Non répondu</button>
    </div>
    ${c.repondu ? "" : `<div class="cs rouge-t">Sans réponse ${depuisTexte(c.nonReponduDepuis || c.cree)}</div>`}

    <h2 class="sec">Statut</h2>
    <div class="statuts">${STATUTS.map(s => `<button type="button" class="${c.statut === s ? "on " + ST_CLASS[s] : ""}" data-act="statut" data-id="${c.id}" data-v="${esc(s)}">${esc(s)}</button>`).join("")}</div>

    <h2 class="sec">Rappels</h2>
    <button type="button" class="btn principal" data-act="nouveauRappel" data-id="${c.id}">⏰ Ajouter un rappel</button>
    ${rs.filter(r => !r.fait).map(r => {
      const retard = new Date(r.quand) < Date.now();
      return `<div class="rappel ${retard ? "retard" : ""}">
        <div><b>${esc(quandTexte(r.quand))}</b>${retard ? ` <span class="badge rouge">En retard</span>` : ""}<div class="cs">${esc(r.note || "")}</div></div>
        <div class="rap-btns">
          <button type="button" class="btn-m" data-act="rappelCal" data-id="${r.id}">📅 Calendrier</button>
          <button type="button" class="btn-m vert" data-act="rappelFait" data-id="${r.id}">✓ Fait</button>
          <button type="button" class="btn-m gris" data-act="rappelSuppr" data-id="${r.id}">🗑</button>
        </div></div>`;
    }).join("")}

    <h2 class="sec">Demandes <span class="nb">${(c.demandes || []).length}</span></h2>
    ${(c.demandes || []).map((d, i) => blocDemande(c, d, i)).join("")}
    <button type="button" class="btn sec-btn" data-act="nouvelleDemande" data-id="${c.id}">＋ Nouvelle demande</button>

    <h2 class="sec">Photos</h2>
    <div class="photos" id="photos"><div class="cs">Chargement…</div></div>
    <label class="btn sec-btn">📷 Ajouter des photos<input id="ajoutPhoto" type="file" accept="image/*" multiple hidden data-id="${c.id}"></label>

    <h2 class="sec">Notes vocales</h2>
    <div id="audios"><div class="cs">Chargement…</div></div>
    <button type="button" class="btn sec-btn" data-act="vocal" data-id="${c.id}">🎙️ Enregistrer une note vocale</button>

    <h2 class="sec">Notes <button type="button" class="lien" data-act="modifClient" data-id="${c.id}">Modifier</button></h2>
    <div class="bloc notes">${c.notes ? esc(c.notes) : `<span class="cs">Aucune note.</span>`}</div>

    <h2 class="sec">Historique</h2>
    <button type="button" class="btn sec-btn" data-act="ajoutHisto" data-id="${c.id}">✏️ Ajouter à l'historique</button>
    <div class="histo">${(c.historique || []).map(h => `<div class="h"><span>${esc(dateCourte(h.d))} · ${esc(heure(h.d))}</span>${esc(h.t)}</div>`).join("") || vide("Vide.")}</div>

    <button type="button" class="btn danger" data-act="supprClient" data-id="${c.id}">Supprimer ce client</button>`;
}

function ecranNonRepondus() {
  const nr = nonRepondus();
  return `<h1 class="titre rouge-t">Non répondus <small>${nr.length} client${nr.length > 1 ? "s" : ""}</small></h1>
    ${nr.length ? nr.map(c => `<div class="carte nr fort" data-act="go" data-href="#/client/${c.id}">
      <div class="ci"><div class="cn">${esc(c.nom)}</div>
        <div class="cs">${esc([c.ville, produitsDe(c)].filter(Boolean).join(" · "))}</div>
        <div class="cr retard">Sans réponse ${depuisTexte(c.nonReponduDepuis || c.cree)}</div></div>
      <div class="cact">${boutonsContact(c.tel, c.id)}<button type="button" class="ib ok" data-act="repondu" data-id="${c.id}" data-v="1" aria-label="Répondu">✓</button></div>
    </div>`).join("") : vide("Aucun client en attente de réponse 👍")}`;
}

const demandesLiees = fid => S.clients.flatMap(c => (c.demandes || []).filter(d => (d.fournisseurs || []).includes(fid)).map(d => ({ c, d })));
function ecranFournisseurs() {
  const l = [...S.fournisseurs].sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  const aTarifs = S.fournisseurs.some(f => (f.tarifs || []).length);
  return `<h1 class="titre">Fournisseurs</h1>
    <button type="button" class="btn principal" data-act="nouveauFournisseur">＋ Nouveau fournisseur</button>
    ${aTarifs ? `<button type="button" class="btn sec-btn" data-act="comparer">⚖️ Comparer les prix</button>` : ""}
    ${l.length ? l.map(f => {
      const n = demandesLiees(f.id).filter(x => actif(x.c)).length;
      const prods = (f.tarifs || []).map(t => t.produit).filter(Boolean).join(", ") || f.produits;
      return `<div class="carte" data-act="go" data-href="#/fournisseur/${f.id}">
        <div class="ci"><div class="cn">${esc(f.nom)}</div>
          <div class="cs">${esc([prods, f.delai && "Délai : " + f.delai].filter(Boolean).join(" · "))}</div>
          ${n ? `<div class="cb"><span class="badge s-attente">${n} demande${n > 1 ? "s" : ""} en cours</span></div>` : ""}</div>
        <div class="cact">${boutonsContact(f.tel)}</div></div>`;
    }).join("") : vide("Aucun fournisseur pour l'instant.")}`;
}

function ecranFournisseur(id) {
  const f = fournisseur(id);
  if (!f) return `<button type="button" class="retour" data-act="go" data-href="#/fournisseurs">‹ Fournisseurs</button>${vide("Fournisseur introuvable.")}`;
  const lies = demandesLiees(id);
  const info = (l, v) => v ? `<div class="info"><span>${l}</span><b>${esc(v)}</b></div>` : "";
  return `<button type="button" class="retour" data-act="retour">‹ Retour</button>
    <h1 class="titre">${esc(f.nom)}</h1>
    <div class="duo">${f.tel ? boutonsContact(f.tel, "", true) : ""}</div>
    ${f.email ? `<a class="btn sec-btn" href="mailto:${esc(f.email)}">✉️ ${esc(f.email)}</a>` : ""}
    <h2 class="sec">Informations <button type="button" class="lien" data-act="modifFournisseur" data-id="${f.id}">Modifier</button></h2>
    <div class="bloc">${info("Contact", f.contact)}${info("Téléphone", f.tel)}${info("Produits", f.produits)}${info("Délai", f.delai)}${info("Autres prix", f.prix)}</div>
    ${(f.tarifs || []).length ? `<h2 class="sec">Tarifs</h2><div class="bloc">${f.tarifs.map(t => `<div class="info"><span>${esc(t.produit)}</span><b>${esc(argent(t.prix))}${t.unite ? " / " + esc(t.unite) : ""}</b></div>`).join("")}</div>` : ""}
    ${f.notes ? `<h2 class="sec">Notes</h2><div class="bloc notes">${esc(f.notes)}</div>` : ""}
    <h2 class="sec">Demandes liées <span class="nb">${lies.length}</span></h2>
    ${lies.length ? lies.map(({ c, d }) => `<div class="carte ${c.repondu ? "" : "nr"}" data-act="go" data-href="#/client/${c.id}">
      <div class="ci"><div class="cn">${esc(c.nom)}</div><div class="cs">${esc([d.produit, d.m2 && d.m2 + " m²", c.ville].filter(Boolean).join(" · "))}</div>
      <div class="cb">${badge(c.statut)}</div></div><div class="cact">${boutonsContact(c.tel, c.id)}</div></div>`).join("")
      : vide("Aucune demande liée.<br>Liez un fournisseur depuis la fiche d'un client (Demande › Modifier).")}
    <button type="button" class="btn danger" data-act="supprFournisseur" data-id="${f.id}">Supprimer ce fournisseur</button>`;
}

function ecranPlus() {
  const st = S.settings;
  const opt = (v, t, cur) => `<option value="${v}" ${String(v) === String(cur) ? "selected" : ""}>${t}</option>`;
  return `<h1 class="titre">Sauvegarde et réglages</h1>
    ${bandeauSauvegarde()}
    <h2 class="sec">Sauvegarde</h2>
    <div class="bloc">
      <div class="cs">Dernière sauvegarde : <b>${S.lastBackup ? esc(quandTexte(new Date(S.lastBackup).toISOString())) : "jamais"}</b></div>
      <div class="cs">Vos données sont uniquement sur cet iPhone. Sauvegardez au moins une fois par semaine dans « Fichiers » (iCloud Drive) ou envoyez-la-vous.</div>
    </div>
    <button type="button" class="btn principal" data-act="sauvegarder">💾 Sauvegarde complète (photos et notes vocales)</button>
    <label class="btn sec-btn">📥 Restaurer une sauvegarde<input id="importFichier" type="file" accept=".json,application/json" hidden></label>
    <button type="button" class="btn sec-btn" data-act="csvClients">📊 Export Excel : clients</button>
    <button type="button" class="btn sec-btn" data-act="csvFournisseurs">📊 Export Excel : fournisseurs</button>

    <h2 class="sec">Mon profil et devis</h2>
    <button type="button" class="btn sec-btn" data-act="profil">👤 Mes coordonnées, TVA, conditions</button>
    <button type="button" class="btn sec-btn" data-act="modeles">💬 Mes messages WhatsApp prêts</button>

    <h2 class="sec">Réglages</h2>
    <label class="champ">Apparence
      <select id="regTheme">${opt("auto", "Automatique (comme l'iPhone)", st.theme)}${opt("clair", "Clair", st.theme)}${opt("sombre", "Sombre", st.theme)}</select></label>
    <label class="champ">Indicatif pour WhatsApp (numéros commençant par 0)
      <select id="regIndicatif">${opt("212", "+212 Maroc", st.indicatif)}${opt("33", "+33 France", st.indicatif)}${opt("34", "+34 Espagne", st.indicatif)}${opt("32", "+32 Belgique", st.indicatif)}</select></label>
    <label class="champ">Alerte par défaut des rappels
      <select id="regAlerte">${ALERTES.map(([v, t]) => opt(v, t, st.alerte)).join("")}</select></label>
    <label class="champ">Relance proposée après un devis envoyé
      <select id="regRelance">${[1, 2, 3, 5, 7, 10].map(v => opt(v, v + " jour" + (v > 1 ? "s" : ""), st.relanceJours)).join("")}</select></label>
    <label class="champ">Méthode pour ajouter au Calendrier
      <select id="regIcs">${opt("A", "A · Lien direct (recommandé)", st.icsMode)}${opt("B", "B · Fichier téléchargé", st.icsMode)}${opt("C", "C · Menu Partager", st.icsMode)}</select></label>
    <button type="button" class="btn sec-btn" data-act="testCal">📅 Tester : rappel dans 10 minutes</button>

    <h2 class="sec">Stockage</h2>
    <div class="bloc" id="stockage"><div class="cs">Calcul…</div></div>

    <h2 class="sec">Aide</h2>
    <div class="bloc cs">
      <b>Installer :</b> dans Safari, touchez Partager ⬆️ puis « Sur l'écran d'accueil ».<br>
      <b>Attention :</b> supprimer l'icône de l'écran d'accueil efface aussi les données. Faites une sauvegarde avant.<br>
      <b>Sans internet :</b> l'app fonctionne normalement.
    </div>
    <div class="version">Aplacados Commercial · version ${VERSION}</div>`;
}

/* ---------- Navigation ---------- */
const ONGLETS = { aujourdhui: "aujourdhui", clients: "clients", client: "clients", nonrepondus: "nonrepondus", fournisseurs: "fournisseurs", fournisseur: "fournisseurs", plus: "plus" };
function liberer() { S.urls.forEach(u => URL.revokeObjectURL(u)); S.urls = []; }
function rendre(garderScroll) {
  const [page, id] = (location.hash.replace(/^#\/?/, "") || "aujourdhui").split("/");
  const y = window.scrollY;
  liberer();
  const v = $("#vue");
  switch (page) {
    case "clients": v.innerHTML = ecranClients(); break;
    case "client": v.innerHTML = ecranClient(id); chargerPhotos(id); chargerAudios(id); break;
    case "nonrepondus": v.innerHTML = ecranNonRepondus(); break;
    case "fournisseurs": v.innerHTML = ecranFournisseurs(); break;
    case "fournisseur": v.innerHTML = ecranFournisseur(id); break;
    case "plus": v.innerHTML = ecranPlus(); infoStockage(); break;
    default: v.innerHTML = ecranAujourdhui();
  }
  document.querySelectorAll(".onglets a").forEach(a => a.classList.toggle("on", a.dataset.tab === (ONGLETS[page] || "aujourdhui")));
  const n = nonRepondus().length, pastille = $("#pastilleNR");
  pastille.textContent = n; pastille.hidden = !n;
  $("#pastillePlus").hidden = !sauvegardeEnRetard();
  window.scrollTo(0, garderScroll ? y : 0);
}
window.addEventListener("hashchange", () => rendre(false));

/* ---------- Feuilles (formulaires plein écran) ---------- */
function ouvrirFeuille(titre, html, monter) {
  fermerFeuille();
  const f = document.createElement("div");
  f.className = "feuille"; f.id = "feuille";
  f.innerHTML = `<div class="f-tete"><button type="button" class="lien" data-act="fermer">Fermer</button><b>${esc(titre)}</b><span></span></div><div class="f-corps">${html}</div>`;
  document.body.appendChild(f);
  document.body.classList.add("bloque");
  if (monter) monter(f);
}
function fermerFeuille() {
  if (S.nettoyage) { try { S.nettoyage(); } catch (_) {} S.nettoyage = null; }
  const f = $("#feuille");
  if (f) { if (f.dataset.url) URL.revokeObjectURL(f.dataset.url); f.remove(); }
  document.body.classList.remove("bloque");
}
const valeurs = form => Object.fromEntries(new FormData(form).entries());

/* Fiche contact (.vcf) exportée depuis l'app Contacts */
function lireVcf(txt) {
  const l = txt.replace(/\r?\n[ \t]/g, "").split(/\r?\n/);
  const champ = re => { const x = l.find(s => re.test(s)); return x ? x.slice(x.indexOf(":") + 1) : ""; };
  const deq = s => s.replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").trim();
  let nom = deq(champ(/^(item\d+\.)?FN[;:]/i));
  if (!nom) nom = deq(champ(/^(item\d+\.)?N[;:]/i).split(";").slice(0, 2).reverse().join(" "));
  const adr = champ(/^(item\d+\.)?ADR[;:]/i).split(";");
  return { nom, tel: deq(champ(/^(item\d+\.)?TEL[;:]/i)), adresse: deq(adr[2] || ""), ville: deq(adr[3] || "") };
}

function formClient(c) {
  const nouveau = !c;
  c = c || { statut: "Nouveau", repondu: true, demandes: [] };
  const villes = [...new Set(S.clients.map(x => x.ville).filter(Boolean))];
  const picker = "contacts" in navigator && "ContactsManager" in window;
  ouvrirFeuille(nouveau ? "Nouveau client" : "Modifier le client", `
    <form id="fClient" class="form">
      ${nouveau ? `${picker ? `<button type="button" class="btn sec-btn" id="btnContacts">📇 Choisir dans mes Contacts</button>` : ""}
        <label class="btn sec-btn">📇 Importer une fiche contact (.vcf)<input id="vcf" type="file" accept=".vcf,text/vcard,text/x-vcard" hidden></label>
        <div class="cs aide-vcf">Dans l'app Contacts : ouvrez le contact › « Partager le contact » › « Enregistrer dans Fichiers », puis choisissez-le ici.</div>` : ""}
      <label class="champ">Nom *<input name="nom" required value="${esc(c.nom)}" autocomplete="off"></label>
      <label class="champ">Téléphone<input name="tel" type="tel" inputmode="tel" value="${esc(c.tel)}" placeholder="06 12 34 56 78"></label>
      <label class="champ">Ville<input name="ville" list="dlVilles" value="${esc(c.ville)}" autocomplete="off"></label>
      <datalist id="dlVilles">${villes.map(v => `<option value="${esc(v)}">`).join("")}</datalist>
      <label class="champ">Adresse du chantier<input name="adresse" value="${esc(c.adresse)}" placeholder="Ex. 12 rue …, quartier …" autocomplete="off"></label>
      ${nouveau ? `<h2 class="sec">Demande</h2>${champsDemande(demandeVide())}` : ""}
      <label class="champ">Statut<select name="statut">${STATUTS.map(s => `<option ${s === c.statut ? "selected" : ""}>${esc(s)}</option>`).join("")}</select></label>
      <label class="champ">Réponse du client<select name="repondu"><option value="1" ${c.repondu ? "selected" : ""}>Répondu</option><option value="0" ${c.repondu ? "" : "selected"}>Non répondu</option></select></label>
      <label class="champ">Notes<textarea name="notes" rows="4">${esc(c.notes)}</textarea></label>
      <button class="btn principal">Enregistrer</button>
    </form>`, f => {
    const remplir = d => { for (const k of ["nom", "tel", "adresse", "ville"]) if (d[k]) f.querySelector(`[name=${k}]`).value = d[k]; toast("Contact importé ✓"); };
    const vcf = $("#vcf", f);
    if (vcf) vcf.onchange = async () => { const file = vcf.files[0]; vcf.value = ""; if (file) remplir(lireVcf(await file.text())); };
    const bc = $("#btnContacts", f);
    if (bc) bc.onclick = async () => {
      try { const [p] = await navigator.contacts.select(["name", "tel", "address"], { multiple: false });
        if (p) remplir({ nom: (p.name || [])[0], tel: (p.tel || [])[0], adresse: ((p.address || [])[0] || {}).addressLine?.join(" "), ville: ((p.address || [])[0] || {}).city });
      } catch (_) {}
    };
    $("#fClient", f).onsubmit = async e => {
      e.preventDefault();
      const v = valeurs(e.target), now = new Date().toISOString();
      const ancien = { ...c };
      Object.assign(c, { nom: v.nom.trim(), tel: v.tel.trim(), ville: v.ville.trim(), adresse: v.adresse.trim(), notes: v.notes.trim(), repondu: v.repondu === "1" });
      if (nouveau) {
        Object.assign(c, { id: uid(), cree: now, historique: [], statut: v.statut, demandes: [] });
        const d = lireDemande(demandeVide(), v);
        if (d.produit || d.couleur || d.dimensions || d.m2 || d.fournisseurs.length) c.demandes.push(d);
        historique(c, "Client créé");
        if (!c.repondu) c.nonReponduDepuis = now;
        if (c.statut === "Vendu") c.venduLe = now;
        await sauverClient(c);
        fermerFeuille(); location.hash = "#/client/" + c.id; toast("Client enregistré ✓");
        if (c.statut === "Devis envoyé") proposerRelance(c);
        return;
      }
      if (ancien.repondu !== c.repondu) { historique(c, c.repondu ? "Marqué « Répondu »" : "Marqué « Non répondu »"); c.nonReponduDepuis = c.repondu ? null : now; }
      await sauverClient(c);
      fermerFeuille();
      if (ancien.statut !== v.statut) await changerStatut(c, v.statut);
      rendre(true); toast("Client enregistré ✓");
    };
  });
}

function champsDemande(d) {
  const produits = [...new Set([...S.clients.flatMap(x => (x.demandes || []).map(y => y.produit)), ...S.fournisseurs.flatMap(f => (f.tarifs || []).map(t => t.produit))].filter(Boolean))];
  return `<label class="champ">Produit<input name="produit" list="dlProduits" value="${esc(d.produit)}" placeholder="Ex. faux plafond, cloison…" autocomplete="off"></label>
    <datalist id="dlProduits">${produits.map(v => `<option value="${esc(v)}">`).join("")}</datalist>
    <label class="champ">Couleur<input name="couleur" value="${esc(d.couleur)}"></label>
    <label class="champ">Dimensions<input name="dimensions" value="${esc(d.dimensions)}" placeholder="Ex. 4 × 3,5 m"></label>
    <label class="champ">Surface (m²)<input name="m2" inputmode="decimal" value="${esc(d.m2)}"></label>
    <label class="champ">Montant TTC (${esc(S.settings.devise)})<input name="montant" inputmode="decimal" value="${d.montant ? esc(String(d.montant).replace(".", ",")) : ""}" placeholder="Calculé automatiquement par le devis"></label>
    ${S.fournisseurs.length ? `<div class="champ">Fournisseurs liés<div class="coches">${S.fournisseurs.map(f => `<label class="coche"><input type="checkbox" name="f_${f.id}" ${(d.fournisseurs || []).includes(f.id) ? "checked" : ""}> ${esc(f.nom)}</label>`).join("")}</div></div>` : ""}`;
}
function lireDemande(d, v) {
  Object.assign(d, { produit: (v.produit || "").trim(), couleur: (v.couleur || "").trim(), dimensions: (v.dimensions || "").trim(),
    m2: (v.m2 || "").trim().replace(".", ","), montant: v.montant && v.montant.trim() ? num(v.montant) : null,
    fournisseurs: S.fournisseurs.filter(x => v["f_" + x.id]).map(x => x.id) });
  return d;
}
function formDemande(c, d) {
  const nouvelle = !d; d = d || demandeVide();
  ouvrirFeuille(nouvelle ? "Nouvelle demande" : "Modifier la demande", `
    <form id="fDem" class="form">${champsDemande(d)}
      <button class="btn principal">Enregistrer</button>
      ${nouvelle ? "" : `<button type="button" class="btn danger" id="supprDem">Supprimer cette demande</button>`}
    </form>`, f => {
    $("#fDem", f).onsubmit = async e => {
      e.preventDefault();
      lireDemande(d, valeurs(e.target));
      if (nouvelle) { c.demandes.push(d); historique(c, `Nouvelle demande : ${d.produit || "sans titre"}`); }
      await sauverClient(c); fermerFeuille(); rendre(true); toast("Demande enregistrée ✓");
    };
    const s = $("#supprDem", f);
    if (s) s.onclick = async () => {
      if (!confirm("Supprimer cette demande ?")) return;
      c.demandes = c.demandes.filter(x => x.id !== d.id); historique(c, `Demande supprimée : ${d.produit || "sans titre"}`);
      await sauverClient(c); fermerFeuille(); rendre(true);
    };
  });
}

function formFournisseur(f) {
  const nouveau = !f; f = f || { tarifs: [] };
  const ligneTarif = t => `<div class="ligne-t"><input class="lt-p" placeholder="Produit" value="${esc(t.produit)}"><input class="lt-x" inputmode="decimal" placeholder="Prix" value="${t.prix ? esc(String(t.prix).replace(".", ",")) : ""}"><select class="lt-u">${UNITES.map(u => `<option ${u === t.unite ? "selected" : ""}>${u}</option>`).join("")}</select><button type="button" class="lt-s" aria-label="Supprimer">✕</button></div>`;
  ouvrirFeuille(nouveau ? "Nouveau fournisseur" : "Modifier", `
    <form id="fFour" class="form">
      <label class="champ">Nom de l'entreprise *<input name="nom" required value="${esc(f.nom)}" autocomplete="off"></label>
      <label class="champ">Personne à contacter<input name="contact" value="${esc(f.contact)}"></label>
      <label class="champ">Téléphone<input name="tel" type="tel" inputmode="tel" value="${esc(f.tel)}"></label>
      <label class="champ">E-mail<input name="email" type="email" inputmode="email" value="${esc(f.email)}"></label>
      <label class="champ">Produits (description)<textarea name="produits" rows="2" placeholder="Ex. plaques de plâtre, rails, isolant">${esc(f.produits)}</textarea></label>
      <label class="champ">Délai de livraison<input name="delai" value="${esc(f.delai)}" placeholder="Ex. 5 jours"></label>
      <div class="champ">Tarifs (${esc(S.settings.devise)} HT, pour comparer les fournisseurs)<div id="tarifs">${(f.tarifs.length ? f.tarifs : [{}]).map(ligneTarif).join("")}</div>
        <button type="button" class="btn sec-btn" id="ajoutTarif">＋ Ajouter un tarif</button></div>
      <label class="champ">Autres prix / conditions<textarea name="prix" rows="2">${esc(f.prix)}</textarea></label>
      <label class="champ">Notes<textarea name="notes" rows="3">${esc(f.notes)}</textarea></label>
      <button class="btn principal">Enregistrer</button>
    </form>`, el => {
    $("#ajoutTarif", el).onclick = () => $("#tarifs", el).insertAdjacentHTML("beforeend", ligneTarif({}));
    $("#tarifs", el).onclick = e => { if (e.target.classList.contains("lt-s")) e.target.closest(".ligne-t").remove(); };
    $("#fFour", el).onsubmit = async e => {
      e.preventDefault();
      const v = valeurs(e.target);
      for (const k of ["nom", "contact", "tel", "email", "produits", "prix", "delai", "notes"]) f[k] = (v[k] || "").trim();
      f.tarifs = [...el.querySelectorAll(".ligne-t")].map(l => ({ produit: l.querySelector(".lt-p").value.trim(), prix: num(l.querySelector(".lt-x").value), unite: l.querySelector(".lt-u").value }))
        .filter(t => t.produit && t.prix);
      if (nouveau) { f.id = uid(); f.cree = new Date().toISOString(); }
      await sauverFournisseur(f);
      fermerFeuille();
      if (nouveau) location.hash = "#/fournisseur/" + f.id; else rendre(true);
      toast("Fournisseur enregistré ✓");
    };
  });
}

function comparer() {
  const produits = [...new Set(S.fournisseurs.flatMap(f => (f.tarifs || []).map(t => t.produit)))].sort((a, b) => a.localeCompare(b, "fr"));
  const n = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const resultat = q => {
    const lignes = S.fournisseurs.flatMap(f => (f.tarifs || []).filter(t => !q || n(t.produit).includes(n(q))).map(t => ({ f, t })))
      .sort((a, b) => n(a.t.produit).localeCompare(n(b.t.produit)) || a.t.prix - b.t.prix);
    if (!lignes.length) return vide("Aucun tarif trouvé.");
    let prec = null, html = "";
    for (const { f, t } of lignes) {
      const groupe = n(t.produit);
      if (groupe !== prec) { html += `<h2 class="sec">${esc(t.produit)}</h2>`; prec = groupe; }
      const min = Math.min(...lignes.filter(x => n(x.t.produit) === groupe).map(x => x.t.prix));
      html += `<div class="carte ${t.prix === min ? "moins-cher" : ""}" data-act="go" data-href="#/fournisseur/${f.id}">
        <div class="ci"><div class="cn">${esc(f.nom)}</div><div class="cs">${f.delai ? "Délai : " + esc(f.delai) : "Délai non renseigné"}</div></div>
        <div class="prix">${esc(argent(t.prix))}<small>/ ${esc(t.unite || "u")}</small>${t.prix === min ? `<span class="badge s-vendu">Moins cher</span>` : ""}</div></div>`;
    }
    return html;
  };
  ouvrirFeuille("Comparer les prix", `
    <input id="cmpQ" class="recherche" type="search" list="dlCmp" placeholder="🔍 Produit (ex. BA13)" autocomplete="off">
    <datalist id="dlCmp">${produits.map(p => `<option value="${esc(p)}">`).join("")}</datalist>
    <div id="cmpR">${resultat("")}</div>`, f => {
    $("#cmpQ", f).oninput = e => { $("#cmpR", f).innerHTML = resultat(e.target.value.trim()); };
    f.addEventListener("click", e => { if (e.target.closest("[data-act=go]")) fermerFeuille(); }, true);
  });
}

function formRappel(c, preset) {
  const demain = new Date(); demain.setDate(demain.getDate() + 1); demain.setHours(9, 0, 0, 0);
  const quand = preset && preset.quand ? preset.quand : demain;
  ouvrirFeuille("Nouveau rappel", `
    <form id="fRap" class="form">
      <div class="cs">Client : <b>${esc(c.nom)}</b></div>
      <div class="puces raccourcis">
        <button type="button" class="puce" data-r="h1">Dans 1 h</button>
        <button type="button" class="puce" data-r="d9">Demain 9 h</button>
        <button type="button" class="puce" data-r="j3">Dans 3 jours</button>
        <button type="button" class="puce" data-r="s1">Dans 1 semaine</button>
      </div>
      <label class="champ">Date et heure<input name="quand" type="datetime-local" required value="${versInput(quand)}"></label>
      <label class="champ">Note<input name="note" placeholder="Ex. Relancer pour le devis" autocomplete="off" value="${esc(preset && preset.note || "")}"></label>
      <label class="champ">Alerte<select name="alerte">${ALERTES.map(([v, t]) => `<option value="${v}" ${v === Number(S.settings.alerte) ? "selected" : ""}>${t}</option>`).join("")}</select></label>
      <button class="btn principal">Enregistrer le rappel</button>
    </form>`, el => {
    el.querySelectorAll("[data-r]").forEach(b => b.onclick = () => {
      const d = new Date();
      if (b.dataset.r === "h1") d.setHours(d.getHours() + 1);
      else { d.setDate(d.getDate() + ({ d9: 1, j3: 3, s1: 7 })[b.dataset.r]); d.setHours(9, 0, 0, 0); }
      el.querySelector("[name=quand]").value = versInput(d);
    });
    $("#fRap", el).onsubmit = async e => {
      e.preventDefault();
      const v = valeurs(e.target), d = new Date(v.quand);
      if (isNaN(d)) return toast("Choisissez une date et une heure.");
      await creerRappel(c, d, v.note.trim(), Number(v.alerte));
    };
  });
}
async function creerRappel(c, d, note, alerte) {
  const r = { id: uid(), clientId: c.id, quand: d.toISOString(), note, alerte, fait: false, cree: new Date().toISOString() };
  await sauverRappel(r);
  historique(c, `Rappel prévu : ${quandTexte(r.quand)}${r.note ? " · " + r.note : ""}`);
  await sauverClient(c);
  rendre(true);
  ouvrirFeuille("Rappel enregistré ✓", `
    <p class="cs">Le rappel apparaît dans l'app. Pour recevoir une alerte sur l'iPhone, ajoutez-le aussi au Calendrier :</p>
    <button type="button" class="btn principal grand" data-act="rappelCal" data-id="${r.id}">📅 Ajouter au Calendrier iPhone</button>
    <button type="button" class="btn sec-btn" data-act="fermer">Plus tard</button>`);
}
/* Après « Devis envoyé » : proposer une relance automatique. */
function proposerRelance(c) {
  const j = Number(S.settings.relanceJours) || 3;
  const d = new Date(); d.setDate(d.getDate() + j); d.setHours(10, 0, 0, 0);
  ouvrirFeuille("Relance du devis", `
    <p class="cs">Le devis est envoyé à <b>${esc(c.nom)}</b>. Voulez-vous un rappel pour le relancer ?</p>
    <button type="button" class="btn principal grand" id="relOui">⏰ Oui, relancer ${esc(quandTexte(d.toISOString()))}</button>
    <button type="button" class="btn sec-btn" id="relAutre">Choisir une autre date</button>
    <button type="button" class="btn sec-btn" data-act="fermer">Non merci</button>`, f => {
    $("#relOui", f).onclick = () => creerRappel(c, d, "Relance devis", Number(S.settings.alerte));
    $("#relAutre", f).onclick = () => formRappel(c, { quand: d, note: "Relance devis" });
  });
}

/* ---------- Messages WhatsApp prêts ---------- */
function remplirModele(m, c) {
  const d = (c.demandes || []).slice(-1)[0] || {};
  const mt = montantClient(c);
  let t = m.replace(/\s*\(\{montant\}\)/g, mt ? ` (${argent(mt)})` : "");
  const rem = { "{prénom}": String(c.nom || "").split(" ")[0], "{prenom}": String(c.nom || "").split(" ")[0], "{nom}": c.nom || "",
    "{produit}": d.produit ? d.produit.charAt(0).toLowerCase() + d.produit.slice(1) : "votre projet", "{m2}": d.m2 ? d.m2 + " m²" : "", "{montant}": mt ? argent(mt) : "",
    "{commercial}": S.settings.commercial.nom || "votre conseiller" };
  for (const [k, v] of Object.entries(rem)) t = t.split(k).join(v);
  return t;
}
function messages(c) {
  ouvrirFeuille("Message WhatsApp", `
    <p class="cs">Touchez un message : WhatsApp s'ouvre avec le texte déjà écrit. Vous pouvez le modifier avant d'envoyer.</p>
    ${S.settings.modeles.map((m, i) => `<a class="modele" href="${esc(waHref(c.tel, remplirModele(m.m, c)))}" target="_blank" rel="noopener" data-act="modeleEnvoye" data-id="${c.id}" data-i="${i}">
      <b>${esc(m.t)}</b><span>${esc(remplirModele(m.m, c))}</span></a>`).join("")}
    <button type="button" class="btn sec-btn" data-act="modeles">✏️ Modifier mes messages</button>`);
}
function editerModeles() {
  const bloc = m => `<div class="bloc modele-ed"><input class="me-t" placeholder="Titre" value="${esc(m.t)}"><textarea class="me-m" rows="4" placeholder="Message">${esc(m.m)}</textarea><button type="button" class="lien me-s">Supprimer</button></div>`;
  ouvrirFeuille("Mes messages", `
    <p class="cs">Mots remplacés automatiquement : <b>{prénom}</b>, <b>{nom}</b>, <b>{produit}</b>, <b>{m2}</b>, <b>{montant}</b>, <b>{commercial}</b>.</p>
    <div id="mods">${S.settings.modeles.map(bloc).join("")}</div>
    <button type="button" class="btn sec-btn" id="modAjout">＋ Ajouter un message</button>
    <button type="button" class="btn principal" id="modOk">Enregistrer</button>
    <button type="button" class="btn sec-btn" id="modReset">Remettre les messages d'origine</button>`, f => {
    $("#modAjout", f).onclick = () => $("#mods", f).insertAdjacentHTML("beforeend", bloc({ t: "", m: "" }));
    $("#mods", f).onclick = e => { if (e.target.classList.contains("me-s")) e.target.closest(".modele-ed").remove(); };
    $("#modOk", f).onclick = async () => {
      S.settings.modeles = [...f.querySelectorAll(".modele-ed")].map(b => ({ t: b.querySelector(".me-t").value.trim(), m: b.querySelector(".me-m").value.trim() })).filter(m => m.m);
      if (!S.settings.modeles.length) S.settings.modeles = MODELES;
      await sauverReglages(); fermerFeuille(); toast("Messages enregistrés ✓");
    };
    $("#modReset", f).onclick = async () => { if (!confirm("Remettre les messages d'origine ?")) return; S.settings.modeles = MODELES; await sauverReglages(); editerModeles(); };
  });
}

/* ---------- Profil et devis ---------- */
function formProfil() {
  const st = S.settings;
  ouvrirFeuille("Mon profil et devis", `
    <form id="fProf" class="form">
      <p class="cs">Ces informations apparaissent sur vos devis PDF et dans vos messages.</p>
      <label class="champ">Mon nom<input name="nom" value="${esc(st.commercial.nom)}" autocomplete="name"></label>
      <label class="champ">Mon téléphone<input name="tel" type="tel" value="${esc(st.commercial.tel)}"></label>
      <label class="champ">Mon e-mail<input name="email" type="email" value="${esc(st.commercial.email)}"></label>
      <h2 class="sec">En-tête du devis</h2>
      <label class="champ">Raison sociale<input name="enom" value="${esc(st.entreprise.nom)}"></label>
      <label class="champ">Adresse de l'entreprise<textarea name="adresse" rows="2">${esc(st.entreprise.adresse)}</textarea></label>
      <label class="champ">RC / ICE<input name="ice" value="${esc(st.entreprise.ice)}"></label>
      <label class="champ">Téléphone de l'entreprise<input name="etel" type="tel" value="${esc(st.entreprise.tel)}"></label>
      <label class="champ">Prochain numéro de devis<input name="prochain" inputmode="numeric" value="${(st.compteurDevis || 0) + 1}"></label>
      <div class="cs">Le devis sera numéroté DEV-${new Date().getFullYear()}-${String((st.compteurDevis || 0) + 1).padStart(4, "0")}.</div>
      <label class="champ">Devise<select name="devise">${["MAD", "DH", "€"].map(v => `<option ${v === st.devise ? "selected" : ""}>${v}</option>`).join("")}</select></label>
      <label class="champ">TVA (%)<input name="tva" inputmode="decimal" value="${esc(String(st.tva).replace(".", ","))}"></label>
      <label class="champ">Validité des devis (jours)<input name="validite" inputmode="numeric" value="${esc(st.validite)}"></label>
      <label class="champ">Conditions (bas du devis, facultatif)<textarea name="conditions" rows="3">${esc(st.entreprise.conditions)}</textarea></label>
      <button class="btn principal">Enregistrer</button>
    </form>`, f => {
    $("#fProf", f).onsubmit = async e => {
      e.preventDefault();
      const v = valeurs(e.target);
      st.commercial = { nom: v.nom.trim(), tel: v.tel.trim(), email: v.email.trim() };
      st.entreprise = { nom: v.enom.trim(), adresse: v.adresse.trim(), ice: v.ice.trim(), tel: v.etel.trim(), conditions: v.conditions.trim() };
      const prochain = Math.round(num(v.prochain)); if (prochain >= 1) st.compteurDevis = prochain - 1;
      st.devise = v.devise; st.tva = num(v.tva); st.validite = Math.max(1, Math.round(num(v.validite)) || 30);
      await sauverReglages(); fermerFeuille(); rendre(true); toast("Profil enregistré ✓");
    };
  });
}

function formDevis(c, d) {
  const st = S.settings;
  const lignes = d.lignes && d.lignes.length ? d.lignes
    : [{ d: [d.produit, d.couleur].filter(Boolean).join(" – ") || "", q: num(d.m2) || "", u: "m²", pu: "" }];
  const ligne = l => `<div class="ligne-d">
    <input class="ld-d" placeholder="Désignation (ex. Faux plafond BA13)" value="${esc(l.d)}">
    <div class="ld-r"><input class="ld-q" inputmode="decimal" placeholder="Qté" value="${l.q === "" ? "" : esc(String(l.q).replace(".", ","))}">
      <select class="ld-u">${UNITES.map(u => `<option ${u === l.u ? "selected" : ""}>${u}</option>`).join("")}</select>
      <input class="ld-p" inputmode="decimal" placeholder="Prix U. HT" value="${l.pu === "" ? "" : esc(String(l.pu).replace(".", ","))}">
      <button type="button" class="ld-s" aria-label="Supprimer">✕</button></div>
    <div class="ld-t"></div></div>`;
  ouvrirFeuille("Devis : " + c.nom, `
    <div class="cs">${d.devisNum ? `Devis n° <b>${esc(d.devisNum)}</b>` : "Le numéro du devis sera attribué à la création du PDF."}</div>
    ${!st.commercial.nom ? `<div class="alerte-sauv" data-act="profil">👤 Ajoutez vos coordonnées pour qu'elles apparaissent sur le devis. Touchez ici.</div>` : ""}
    <div id="lignes">${lignes.map(ligne).join("")}</div>
    <button type="button" class="btn sec-btn" id="ajLigne">＋ Ajouter une ligne</button>
    <label class="champ">TVA (%)<input id="dvTva" inputmode="decimal" value="${esc(String(d.tva ?? st.tva).replace(".", ","))}"></label>
    <div class="bloc totaux" id="totaux"></div>
    <button type="button" class="btn principal grand" id="dvPdf">📄 Créer et envoyer le PDF</button>
    <button type="button" class="btn sec-btn" id="dvSave">Enregistrer sans PDF</button>`, f => {
    const lire = () => [...f.querySelectorAll(".ligne-d")].map(x => ({ d: x.querySelector(".ld-d").value.trim(), q: num(x.querySelector(".ld-q").value),
      u: x.querySelector(".ld-u").value, pu: num(x.querySelector(".ld-p").value) })).filter(l => l.d || l.pu);
    const calc = () => {
      f.querySelectorAll(".ligne-d").forEach(x => { const t = num(x.querySelector(".ld-q").value) * num(x.querySelector(".ld-p").value); x.querySelector(".ld-t").textContent = t ? "Total HT : " + argent(t) : ""; });
      const ls = lire(), ht = ls.reduce((t, l) => t + l.q * l.pu, 0), tva = num($("#dvTva", f).value), ttc = ht * (1 + tva / 100);
      $("#totaux", f).innerHTML = `<div class="info"><span>Total HT</span><b>${argent(ht)}</b></div><div class="info"><span>TVA ${tva.toLocaleString("fr-FR")} %</span><b>${argent(ttc - ht)}</b></div><div class="info total"><span>Total TTC</span><b>${argent(ttc)}</b></div>`;
      return { ls, ht, tva, ttc };
    };
    calc();
    f.addEventListener("input", calc);
    $("#ajLigne", f).onclick = () => { $("#lignes", f).insertAdjacentHTML("beforeend", ligne({ d: "", q: "", u: "m²", pu: "" })); calc(); };
    $("#lignes", f).onclick = e => { if (e.target.classList.contains("ld-s")) { e.target.closest(".ligne-d").remove(); calc(); } };
    const appliquer = r => { d.lignes = r.ls; d.tva = r.tva; d.montant = Math.round(r.ttc * 100) / 100; };
    $("#dvSave", f).onclick = async () => { appliquer(calc()); await sauverClient(c); fermerFeuille(); rendre(true); toast("Devis enregistré ✓"); };
    $("#dvPdf", f).onclick = async () => {
      const r = calc();
      if (!r.ls.length || !r.ht) return alert("Ajoutez au moins une ligne avec une quantité et un prix.");
      appliquer(r);
      const nouveauNum = !d.devisNum;
      if (nouveauNum) { st.compteurDevis = (st.compteurDevis || 0) + 1; d.devisNum = `DEV-${new Date().getFullYear()}-${String(st.compteurDevis).padStart(4, "0")}`; }
      d.devisDate = new Date().toISOString();
      const fichier = new File([pdfDevis(c, d)], `Devis-${d.devisNum}-${c.nom.replace(/[^\w-]+/g, "-")}.pdf`, { type: "application/pdf" });
      const envoye = partagerOuTelecharger(fichier); // appelé tout de suite (exigence d'iOS)
      if (nouveauNum) await sauverReglages();
      historique(c, `Devis ${d.devisNum} créé : ${argent(d.montant)} TTC`);
      await sauverClient(c);
      const ok = await envoye;
      fermerFeuille(); rendre(true);
      if (ok && c.statut !== "Devis envoyé" && c.statut !== "Vendu") {
        ouvrirFeuille("Devis créé ✓", `<p class="cs">Voulez-vous passer <b>${esc(c.nom)}</b> au statut « Devis envoyé » ?</p>
          <button type="button" class="btn principal grand" id="pDevis">Oui, devis envoyé</button>
          <button type="button" class="btn sec-btn" data-act="fermer">Non</button>`, g => {
          $("#pDevis", g).onclick = async () => { fermerFeuille(); await changerStatut(c, "Devis envoyé"); rendre(true); };
        });
      }
    };
  });
}

/* Montant en toutes lettres (français) */
function enLettres(n) {
  const U = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf"];
  const DZ = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante"];
  const m100 = x => {
    if (x < 20) return U[x];
    let d = Math.floor(x / 10), u = x % 10;
    if (d === 7 || d === 9) { d--; u += 10; }
    const base = d === 8 ? "quatre-vingt" : DZ[d];
    if (u === 0) return d === 8 ? "quatre-vingts" : base;
    if (d !== 8 && (u === 1 || (u === 11 && d === 6))) return base + " et " + U[u];
    return base + "-" + U[u];
  };
  const m1000 = x => {
    const c = Math.floor(x / 100), r = x % 100;
    if (!c) return m100(r);
    const s = c === 1 ? "cent" : U[c] + " cent";
    return r ? s + " " + m100(r) : (c > 1 ? s + "s" : s);
  };
  const sansS = t => t.replace(/(cent|vingt)s$/, "$1");
  if (n === 0) return "zéro";
  const parts = [], mds = Math.floor(n / 1e9), mns = Math.floor(n / 1e6) % 1000, mil = Math.floor(n / 1000) % 1000, r = n % 1000;
  if (mds) parts.push(m1000(mds) + " milliard" + (mds > 1 ? "s" : ""));
  if (mns) parts.push(m1000(mns) + " million" + (mns > 1 ? "s" : ""));
  if (mil) parts.push(mil === 1 ? "mille" : sansS(m1000(mil)) + " mille");
  if (r) parts.push(m1000(r));
  return parts.join(" ");
}
function sommeEnLettres(montant) {
  const euro = S.settings.devise === "€";
  const entier = Math.floor(Math.round(montant * 100) / 100), cts = Math.round((montant - entier) * 100);
  const unite = euro ? "euro" : "dirham";
  let t = enLettres(entier) + (entier >= 1e6 && entier % 1e6 === 0 ? " de " : " ") + unite + (entier > 1 ? "s" : "");
  if (cts) t += " et " + enLettres(cts) + " centime" + (cts > 1 ? "s" : "");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function pdfDevis(c, d) {
  const st = S.settings, e = st.entreprise, doc = new PDF.Doc();
  const NOIR = [17, 24, 39], GRIS = [107, 114, 128], BLEU = [45, 99, 200], FOND = [237, 240, 244], LIGNE = [226, 229, 234],
        TURQ = [117, 205, 215], CYAN = [34, 195, 214];
  const G = 51, D = 547, X = { n: 54, des: 71, qte: 365, pu: 455, tot: D };
  const nb2 = n => Number(n).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const unite = u => u === "u" ? "U" : u === "forfait" ? "Forf." : u;

  // En-tête : logo APLAC▲DOS et coordonnées de l'entreprise
  const T = 17, y0 = 788, wA = PDF.largeur("APLAC", T, true) * 0.925;
  doc.texte(G, y0, "APLAC", T, true, NOIR);
  const tx = G + wA + 1, tw = T * 0.62;
  doc.poly([[tx, y0], [tx + tw, y0], [tx + tw / 2, y0 + T * 0.72]], CYAN);
  doc.texte(tx + tw + 1, y0, "DOS", T, true, NOIR);
  let yd = 799;
  doc.texte(353, yd, e.nom, 10, true, NOIR); yd -= 15;
  [...String(e.adresse || "").split(/\n/), e.ice, e.tel && "Tél: " + e.tel].filter(Boolean).forEach(t => { doc.texte(353, yd, t, 8, false, GRIS); yd -= 12.5; });
  doc.trait(G, 722, D, 722, LIGNE, 0.8);

  // Client et devis
  doc.texte(G, 694, "CLIENT", 10.5, true, BLEU);
  doc.texte(353, 694, "DEVIS", 10.5, true, BLEU);
  PDF.couper(c.nom, 270, 9.5, true).forEach((t, i) => doc.texte(G, 671 - i * 12, t, 9.5, true, NOIR));
  doc.texte(353, 671, "Devis N°", 9, false, GRIS); doc.texte(353 + PDF.largeur("Devis N°", 9) + 10, 671, d.devisNum, 9, true, NOIR);
  doc.texte(353, 651, "Date", 9, false, GRIS); doc.texte(353 + PDF.largeur("Date", 9) + 9, 651, new Date(d.devisDate).toLocaleDateString("fr-FR"), 9, true, NOIR);

  // Tableau
  let y;
  const enteteTable = haut => {
    doc.rect(G, haut - 21, D - G, 21, FOND);
    const b = haut - 14;
    doc.texte(X.n, b, "N°", 8, true, GRIS); doc.texte(X.des, b, "Designation", 8, true, GRIS);
    doc.texteD(X.qte, b, "Qté", 8, true, GRIS); doc.texteD(X.pu, b, "P.U H.T", 8, true, GRIS); doc.texteD(X.tot, b, "Total", 8, true, GRIS);
    y = haut - 21;
  };
  enteteTable(645);
  let ht = 0;
  d.lignes.forEach((l, i) => {
    const txt = PDF.couper(l.d || "-", 228, 9);
    const h = 19 + (txt.length - 1) * 13 + 16;
    if (y - h < 150) { doc.nouvellePage(); enteteTable(800); }
    const b = y - 19, tot = l.q * l.pu; ht += tot;
    doc.texte(X.n, b, String(i + 1), 8, false, GRIS);
    txt.forEach((t, k) => doc.texte(X.des, b - k * 13, t, 9, false, NOIR));
    doc.texteD(X.qte, b, `${nb2(l.q)} ${unite(l.u)}`, 9, false, NOIR);
    doc.texteD(X.pu, b, `${nb2(l.pu)} ${st.devise}`, 9, false, NOIR);
    doc.texteD(X.tot, b, `${nb2(tot)} ${st.devise}`, 9, true, NOIR);
    y -= h;
    doc.trait(G, y, D, y, LIGNE, 0.8);
  });

  // Totaux (style Aplacados Commercial)
  if (y < 230) { doc.nouvellePage(); y = 800; }
  const tva = d.tva ?? st.tva, ttc = ht * (1 + tva / 100);
  y -= 24;
  doc.texte(350, y, "Total HT", 10, false, GRIS); doc.texteD(D, y, argent(ht), 10, false, NOIR); y -= 16;
  doc.texte(350, y, `TVA ${tva.toLocaleString("fr-FR")} %`, 10, false, GRIS); doc.texteD(D, y, argent(ttc - ht), 10, false, NOIR); y -= 26;
  doc.rect(340, y - 8, D - 340 + 4, 26, TURQ);
  doc.texte(350, y, "Total TTC", 12, true, NOIR); doc.texteD(D - 6, y, argent(ttc), 12, true, NOIR);

  // Somme en lettres
  y -= 44;
  doc.trait(G, y, 256, y, NOIR, 0.9);
  y -= 20;
  doc.texte(G, y, "Arrêté le présent devis à la somme de", 8.5, false, NOIR); y -= 13.5;
  PDF.couper(sommeEnLettres(Math.round(ttc * 100) / 100), 440, 8.5).forEach(t => { doc.texte(G, y, t, 8.5, false, NOIR); y -= 13.5; });
  if (e.conditions) {
    y -= 12;
    PDF.couper(e.conditions, 440, 8).forEach(t => { doc.texte(G, y, t, 8, false, GRIS); y -= 11; });
  }
  return doc.construire(null);
}

/* ---------- Calendrier (.ics) ---------- */
function icsDate(d) { return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`; }
const icsEsc = s => String(s || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
function creerIcs({ uid: id, titre, description, debut, alerte, lieu }) {
  const fin = new Date(debut.getTime() + 30 * 60000);
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Aplacados//Commercial//FR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT", `UID:${id}@aplacados-commercial`, "DTSTAMP:" + icsDate(new Date()),
    "DTSTART:" + icsDate(debut), "DTEND:" + icsDate(fin),
    "SUMMARY:" + icsEsc(titre), "DESCRIPTION:" + icsEsc(description), ...(lieu ? ["LOCATION:" + icsEsc(lieu)] : []),
    "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + icsEsc(titre), `TRIGGER:-PT${Number(alerte) || 0}M`, "END:VALARM",
    "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
}
async function ouvrirIcs(texte, nom) {
  const mode = S.settings.icsMode;
  if (mode === "C") {
    const f = new File([texte], nom, { type: "text/calendar" });
    if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch (_) {} return; }
  }
  const a = document.createElement("a");
  if (mode === "B" || mode === "C") {
    const url = URL.createObjectURL(new Blob([texte], { type: "text/calendar;charset=utf-8" }));
    a.href = url; a.download = nom; setTimeout(() => URL.revokeObjectURL(url), 60000);
  } else a.href = "data:text/calendar;charset=utf-8," + encodeURIComponent(texte);
  document.body.appendChild(a); a.click(); a.remove();
}
function icsRappel(r) {
  const c = client(r.clientId) || { nom: "Client" };
  const desc = [r.note, c.tel && "Tél : " + c.tel, produitsDe(c) && "Produit : " + produitsDe(c), c.ville && "Ville : " + c.ville].filter(Boolean).join("\n");
  ouvrirIcs(creerIcs({ uid: r.id, titre: "Rappel : " + c.nom, description: desc, debut: new Date(r.quand), alerte: r.alerte ?? S.settings.alerte, lieu: adresseComplete(c) }),
    "rappel-" + c.nom.replace(/[^\w-]+/g, "-").toLowerCase() + ".ics");
}

/* ---------- Photos ---------- */
function compresser(file, max = 1600, q = 0.78) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const r = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const cv = document.createElement("canvas");
      cv.width = Math.round(img.naturalWidth * r); cv.height = Math.round(img.naturalHeight * r);
      cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      cv.toBlob(b => b ? res(b) : rej(new Error("Photo illisible")), "image/jpeg", q);
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("Photo illisible")); };
    img.src = url;
  });
}
async function chargerPhotos(id) {
  const ph = (await DB.byIndex("photos", "clientId", id)).sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  const box = $("#photos"); if (!box) return;
  box.innerHTML = ph.length ? ph.map(p => { const u = URL.createObjectURL(p.blob); S.urls.push(u);
    return `<img src="${u}" alt="Photo" data-act="voirPhoto" data-id="${p.id}">`; }).join("") : `<div class="cs">Aucune photo.</div>`;
}
async function ajouterPhotos(input) {
  const c = client(input.dataset.id); if (!c || !input.files.length) return;
  const n = input.files.length; toast(`Ajout de ${n} photo${n > 1 ? "s" : ""}…`, 10000);
  let ok = 0;
  for (const file of input.files) {
    try { await DB.put("photos", { id: uid(), clientId: c.id, blob: await compresser(file), date: new Date().toISOString() }); ok++; }
    catch (e) { console.error(e); }
  }
  input.value = "";
  historique(c, `${ok} photo${ok > 1 ? "s" : ""} ajoutée${ok > 1 ? "s" : ""}`);
  await sauverClient(c);
  rendre(true);
  toast(ok === n ? "Photos ajoutées ✓" : `${ok} sur ${n} photos ajoutées`);
}
async function voirPhoto(pid) {
  const p = await DB.get("photos", pid); if (!p) return;
  const u = URL.createObjectURL(p.blob);
  ouvrirFeuille("Photo", `<img class="photo-grande" src="${u}" alt="Photo">
    <button type="button" class="btn sec-btn" data-act="partagerPhoto" data-id="${p.id}">⬆️ Partager / Enregistrer</button>
    <button type="button" class="btn danger" data-act="supprPhoto" data-id="${p.id}">Supprimer la photo</button>`,
    f => { f.dataset.url = u; });
}

/* ---------- Notes vocales ---------- */
async function chargerAudios(id) {
  const au = (await DB.byIndex("audios", "clientId", id)).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const box = $("#audios"); if (!box) return;
  box.innerHTML = au.length ? au.map(a => { const u = URL.createObjectURL(a.blob); S.urls.push(u);
    return `<div class="audio"><div class="au-t"><b>${esc(quandTexte(a.date))}</b><span class="cs">${fmtDuree(a.duree || 0)}</span>
      <button type="button" class="lien" data-act="supprAudio" data-id="${a.id}">Supprimer</button></div>
      <audio controls preload="metadata" src="${u}"></audio></div>`; }).join("") : `<div class="cs">Aucune note vocale.</div>`;
}
function enregistrerVocal(c) {
  if (!window.MediaRecorder || !navigator.mediaDevices) return alert("L'enregistrement audio n'est pas disponible sur cet appareil.");
  ouvrirFeuille("Note vocale", `<div class="rec">
      <div id="recTemps" class="rec-temps">0:00</div>
      <button type="button" class="btn principal grand" id="recBtn">🎙️ Commencer l'enregistrement</button>
      <p class="cs">Client : <b>${esc(c.nom)}</b>. Parlez près du micro. Touchez à nouveau pour arrêter et enregistrer.</p></div>`, f => {
    let rec = null, stream = null, morceaux = [], t0 = 0, minuteur = null, annule = false;
    S.nettoyage = () => { annule = true; clearInterval(minuteur); if (rec && rec.state === "recording") rec.stop(); if (stream) stream.getTracks().forEach(t => t.stop()); };
    const btn = $("#recBtn", f);
    btn.onclick = async () => {
      if (rec) { if (rec.state === "recording") { btn.disabled = true; rec.stop(); } return; }
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
      catch (_) { return alert("Le micro est refusé. Autorisez-le : Réglages de l'iPhone › Safari › Micro."); }
      const type = ["audio/mp4", "audio/webm", "audio/ogg"].find(t => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t));
      rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      rec.ondataavailable = e => { if (e.data && e.data.size) morceaux.push(e.data); };
      rec.onstop = async () => {
        clearInterval(minuteur); stream.getTracks().forEach(t => t.stop());
        if (annule) return;
        const duree = Math.max(1, Math.round((Date.now() - t0) / 1000));
        const blob = new Blob(morceaux, { type: rec.mimeType || type || "audio/mp4" });
        await DB.put("audios", { id: uid(), clientId: c.id, blob, date: new Date().toISOString(), duree });
        historique(c, `Note vocale (${fmtDuree(duree)})`); await sauverClient(c);
        S.nettoyage = null; fermerFeuille(); rendre(true); toast("Note vocale enregistrée ✓");
      };
      rec.start(); t0 = Date.now();
      minuteur = setInterval(() => { $("#recTemps", f).textContent = fmtDuree(Math.round((Date.now() - t0) / 1000)); }, 250);
      btn.textContent = "⏹ Arrêter et enregistrer"; btn.classList.add("rouge-bg");
      $("#recTemps", f).classList.add("on");
    };
  });
}

/* ---------- Partage de fichiers ---------- */
async function partagerOuTelecharger(file) {
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; }
    catch (e) { if (e.name === "AbortError") return false; }
  }
  const url = URL.createObjectURL(file), a = document.createElement("a");
  a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}
const blobVersB64 = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] || ""); r.onerror = () => rej(r.error); r.readAsDataURL(b); });
function b64VersBlob(b64, type) { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Blob([u], { type: type || "application/octet-stream" }); }
const taille = o => o > 1048576 ? (o / 1048576).toFixed(1).replace(".", ",") + " Mo" : Math.max(1, Math.round(o / 1024)) + " Ko";

async function preparerSauvegarde() {
  toast("Préparation de la sauvegarde…", 30000);
  const enB64 = async (rows) => { const out = []; for (const p of rows) out.push({ ...p, blob: undefined, type: p.blob.type, data: await blobVersB64(p.blob) }); return out; };
  const photos = await enB64(await DB.all("photos")), audios = await enB64(await DB.all("audios"));
  const data = { app: "aplacados-commercial", format: 2, version: VERSION, exporte: new Date().toISOString(),
    settings: S.settings, clients: S.clients, fournisseurs: S.fournisseurs, rappels: S.rappels, photos, audios };
  const file = new File([JSON.stringify(data)], `aplacados-sauvegarde-${tampon()}.json`, { type: "application/json" });
  toast("Sauvegarde prête ✓");
  ouvrirFeuille("Sauvegarde prête", `
    <div class="bloc"><div class="cs">${S.clients.length} clients · ${S.fournisseurs.length} fournisseurs · ${photos.length} photos · ${audios.length} notes vocales · ${taille(file.size)}</div></div>
    <p class="cs">Touchez le bouton, puis choisissez <b>« Enregistrer dans Fichiers »</b> (iCloud Drive conseillé), ou envoyez-la-vous par e-mail ou WhatsApp.</p>
    <button type="button" class="btn principal grand" id="btnEnvoyer">💾 Enregistrer la sauvegarde</button>`, f => {
    $("#btnEnvoyer", f).onclick = async () => {
      if (await partagerOuTelecharger(file)) {
        S.lastBackup = Date.now(); await DB.setMeta("lastBackup", S.lastBackup);
        fermerFeuille(); rendre(true); toast("Sauvegarde enregistrée ✓");
      }
    };
  });
}
async function restaurer(input) {
  const file = input.files[0]; input.value = "";
  if (!file) return;
  let d;
  try { d = JSON.parse(await file.text()); } catch (_) { return alert("Ce fichier n'est pas une sauvegarde valide."); }
  if (d.app !== "aplacados-commercial" || !Array.isArray(d.clients)) return alert("Ce fichier n'est pas une sauvegarde Aplacados.");
  const quand = d.exporte ? dateCourte(d.exporte) : "date inconnue";
  if (!confirm(`Restaurer la sauvegarde du ${quand} ?\n\n${d.clients.length} clients, ${(d.fournisseurs || []).length} fournisseurs, ${(d.photos || []).length} photos, ${(d.audios || []).length} notes vocales.\n\n⚠️ Toutes les données actuelles de l'app seront remplacées.`)) return;
  try {
    toast("Restauration…", 30000);
    const versBlob = rows => (rows || []).map(p => { const { data, type, ...reste } = p; return { ...reste, blob: b64VersBlob(data, type) }; });
    d.photos = versBlob(d.photos); d.audios = versBlob(d.audios);
    d.settings = { ...DEFAULTS, ...(d.settings || {}) };
    await DB.replaceAll(d);
    await charger(); appliquerTheme();
    location.hash = "#/aujourdhui"; rendre(false);
    toast("Sauvegarde restaurée ✓");
  } catch (e) { console.error(e); alert("La restauration a échoué. Vos données actuelles n'ont pas été modifiées."); }
}

function csv(lignes) {
  const cel = v => { const s = String(v ?? ""); return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return "\uFEFF" + lignes.map(l => l.map(cel).join(";")).join("\r\n");
}
const nbExcel = n => n ? String(Math.round(n * 100) / 100).replace(".", ",") : "";
function exporterClients() {
  const l = [["Nom", "Téléphone", "Ville", "Adresse", "Statut", "Réponse", "Demandes", "Surface m²", "Montant TTC", "Fournisseurs", "Prochain rappel", "Notes", "Créé le", "Vendu le"]];
  for (const c of [...S.clients].sort((a, b) => a.nom.localeCompare(b.nom, "fr"))) {
    const pr = prochainRappel(c.id);
    const dem = (c.demandes || []).map(d => [d.produit, d.couleur, d.dimensions].filter(Boolean).join(" ")).filter(Boolean).join(" | ");
    const fs = [...new Set((c.demandes || []).flatMap(d => d.fournisseurs || []))].map(fournisseur).filter(Boolean).map(f => f.nom).join(", ");
    l.push([c.nom, c.tel, c.ville, c.adresse, c.statut, c.repondu ? "Répondu" : "Non répondu", dem, nbExcel(m2Client(c)), nbExcel(montantClient(c)), fs,
      pr ? new Date(pr.quand).toLocaleString("fr-FR") : "", c.notes, c.cree ? dateCourte(c.cree) : "", c.venduLe && c.statut === "Vendu" ? dateCourte(c.venduLe) : ""]);
  }
  partagerOuTelecharger(new File([csv(l)], `aplacados-clients-${tampon()}.csv`, { type: "text/csv" }));
}
function exporterFournisseurs() {
  const l = [["Nom", "Contact", "Téléphone", "E-mail", "Produits", "Tarifs", "Autres prix", "Délai", "Demandes liées", "Notes"]];
  for (const f of [...S.fournisseurs].sort((a, b) => a.nom.localeCompare(b.nom, "fr")))
    l.push([f.nom, f.contact, f.tel, f.email, f.produits, (f.tarifs || []).map(t => `${t.produit} : ${argent(t.prix)}/${t.unite}`).join(" | "), f.prix, f.delai,
      demandesLiees(f.id).map(x => x.c.nom).join(", "), f.notes]);
  partagerOuTelecharger(new File([csv(l)], `aplacados-fournisseurs-${tampon()}.csv`, { type: "text/csv" }));
}
async function infoStockage() {
  const box = $("#stockage"); if (!box) return;
  let t = "";
  try {
    if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); t += `Espace utilisé : <b>${taille(e.usage || 0)}</b><br>`; }
    if (navigator.storage && navigator.storage.persisted) t += (await navigator.storage.persisted()) ? "Stockage durable : <b>oui ✓</b>" : "Stockage durable : <b>non garanti</b> (installez l'app sur l'écran d'accueil)";
  } catch (_) {}
  box.innerHTML = `<div class="cs">${t || "Information indisponible."}</div>`;
}

/* ---------- Actions ---------- */
const demandeDe = el => { const c = client(el.dataset.id); return [c, c && (c.demandes || []).find(d => d.id === el.dataset.d)]; };
const A = {
  go: el => { location.hash = el.dataset.href; },
  retour: () => { if (history.length > 1) history.back(); else location.hash = "#/clients"; },
  fermer: () => fermerFeuille(),
  contact: async el => {
    const c = client(el.dataset.id); if (!c) return;
    historique(c, el.dataset.type === "Appel" ? "Appel" : "Message WhatsApp");
    c.dernierContact = new Date().toISOString();
    await sauverClient(c);
  },
  modeleEnvoye: async el => {
    const c = client(el.dataset.id), m = S.settings.modeles[Number(el.dataset.i)]; if (!c) return;
    historique(c, "WhatsApp : " + (m ? m.t : "message")); c.dernierContact = new Date().toISOString();
    await sauverClient(c); fermerFeuille(); rendre(true);
  },
  messages: el => messages(client(el.dataset.id)),
  modeles: () => editerModeles(),
  profil: () => formProfil(),
  nouveauClient: () => formClient(null),
  modifClient: el => formClient(client(el.dataset.id)),
  supprClient: async el => {
    const c = client(el.dataset.id);
    if (!c || !confirm(`Supprimer définitivement ${c.nom} (avec ses photos, notes vocales et rappels) ?`)) return;
    await DB.del("clients", c.id);
    for (const s of ["photos", "audios", "rappels"]) await DB.delByIndex(s, "clientId", c.id);
    S.clients = S.clients.filter(x => x.id !== c.id); S.rappels = S.rappels.filter(r => r.clientId !== c.id);
    location.hash = "#/clients"; toast("Client supprimé");
  },
  nouvelleDemande: el => formDemande(client(el.dataset.id), null),
  modifDemande: el => { const [c, d] = demandeDe(el); if (d) formDemande(c, d); },
  devis: el => { const [c, d] = demandeDe(el); if (d) formDevis(c, d); },
  repondu: async el => {
    const c = client(el.dataset.id), v = el.dataset.v === "1";
    if (!c || c.repondu === v) return;
    c.repondu = v; c.nonReponduDepuis = v ? null : new Date().toISOString();
    historique(c, v ? "Marqué « Répondu »" : "Marqué « Non répondu »");
    await sauverClient(c); rendre(true);
  },
  statut: async el => { const c = client(el.dataset.id); if (!c) return; await changerStatut(c, el.dataset.v); rendre(true); },
  nouveauRappel: el => formRappel(client(el.dataset.id)),
  rappelCal: el => { const r = S.rappels.find(x => x.id === el.dataset.id); if (r) icsRappel(r); },
  rappelFait: async el => {
    const r = S.rappels.find(x => x.id === el.dataset.id); if (!r) return;
    r.fait = true; r.faitLe = new Date().toISOString(); await sauverRappel(r);
    const c = client(r.clientId); if (c) { historique(c, `Rappel fait (${quandTexte(r.quand)})`); await sauverClient(c); }
    rendre(true); toast("Rappel terminé ✓");
  },
  rappelSuppr: async el => {
    if (!confirm("Supprimer ce rappel ?\n(S'il est dans le Calendrier iPhone, supprimez-le aussi là-bas.)")) return;
    await DB.del("rappels", el.dataset.id); S.rappels = S.rappels.filter(r => r.id !== el.dataset.id); rendre(true);
  },
  ajoutHisto: el => {
    const c = client(el.dataset.id); if (!c) return;
    ouvrirFeuille("Ajouter à l'historique", `<form id="fHisto" class="form">
      <label class="champ">Que s'est-il passé ?<textarea name="t" rows="4" required placeholder="Ex. Devis envoyé par WhatsApp, client intéressé"></textarea></label>
      <button class="btn principal">Ajouter</button></form>`, f => {
      $("#fHisto", f).onsubmit = async e => { e.preventDefault(); const t = valeurs(e.target).t.trim(); if (!t) return;
        historique(c, t); c.dernierContact = new Date().toISOString(); await sauverClient(c); fermerFeuille(); rendre(true); };
    });
  },
  voirPhoto: el => voirPhoto(el.dataset.id),
  partagerPhoto: async el => { const p = await DB.get("photos", el.dataset.id); if (p) partagerOuTelecharger(new File([p.blob], "photo.jpg", { type: "image/jpeg" })); },
  supprPhoto: async el => { if (!confirm("Supprimer cette photo ?")) return; await DB.del("photos", el.dataset.id); fermerFeuille(); rendre(true); },
  vocal: el => enregistrerVocal(client(el.dataset.id)),
  supprAudio: async el => { if (!confirm("Supprimer cette note vocale ?")) return; await DB.del("audios", el.dataset.id); rendre(true); },
  nouveauFournisseur: () => formFournisseur(null),
  modifFournisseur: el => formFournisseur(fournisseur(el.dataset.id)),
  supprFournisseur: async el => {
    const f = fournisseur(el.dataset.id);
    if (!f || !confirm(`Supprimer le fournisseur ${f.nom} ?`)) return;
    await DB.del("fournisseurs", f.id); S.fournisseurs = S.fournisseurs.filter(x => x.id !== f.id);
    for (const c of S.clients) {
      let change = false;
      for (const d of c.demandes || []) if ((d.fournisseurs || []).includes(f.id)) { d.fournisseurs = d.fournisseurs.filter(x => x !== f.id); change = true; }
      if (change) await sauverClient(c);
    }
    location.hash = "#/fournisseurs"; toast("Fournisseur supprimé");
  },
  comparer: () => comparer(),
  filtre: el => { S.filtre.statut = el.dataset.v; rendre(true); },
  sauvegarder: () => preparerSauvegarde(),
  csvClients: () => exporterClients(),
  csvFournisseurs: () => exporterFournisseurs(),
  testCal: () => ouvrirIcs(creerIcs({ uid: uid(), titre: "Test rappel Aplacados", description: "Rappel de test créé par l'app", debut: new Date(Date.now() + 10 * 60000), alerte: 5 }), "test-aplacados.ics")
};

document.addEventListener("click", e => {
  const el = e.target.closest("[data-act]");
  if (el && A[el.dataset.act]) A[el.dataset.act](el, e);
});
document.addEventListener("input", e => {
  if (e.target.id === "recherche") { S.filtre.q = e.target.value; $("#liste").innerHTML = listeClients(); }
});
document.addEventListener("change", async e => {
  const t = e.target, st = S.settings;
  const regler = async (k, v) => { st[k] = v; await sauverReglages(); toast("Enregistré ✓"); };
  if (t.id === "filtreVille") { S.filtre.ville = t.value; $("#liste").innerHTML = listeClients(); }
  else if (t.id === "ajoutPhoto") ajouterPhotos(t);
  else if (t.id === "importFichier") restaurer(t);
  else if (t.id === "regIndicatif") regler("indicatif", t.value);
  else if (t.id === "regAlerte") regler("alerte", Number(t.value));
  else if (t.id === "regRelance") regler("relanceJours", Number(t.value));
  else if (t.id === "regIcs") regler("icsMode", t.value);
  else if (t.id === "regTheme") { await regler("theme", t.value); appliquerTheme(); }
});

/* ---------- Démarrage ---------- */
(async function demarrer() {
  try { await charger(); }
  catch (e) { $("#vue").innerHTML = vide("Impossible d'ouvrir le stockage de l'iPhone. Fermez et rouvrez l'app."); console.error(e); return; }
  appliquerTheme();
  rendre(false);
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !$("#feuille")) rendre(true); });

  if ("serviceWorker" in navigator) {
    try {
      const avaitControleur = !!navigator.serviceWorker.controller;
      const reg = await navigator.serviceWorker.register("sw.js");
      const proposer = w => { const b = $("#maj"); b.hidden = false; b.onclick = () => w.postMessage("activer"); };
      if (reg.waiting && avaitControleur) proposer(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const w = reg.installing;
        w && w.addEventListener("statechange", () => { if (w.state === "installed" && avaitControleur) proposer(w); });
      });
      let recharge = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => { if (avaitControleur && !recharge) { recharge = true; location.reload(); } });
      reg.update().catch(() => {});
    } catch (e) { console.warn("Service worker :", e); }
  }
})();
