/* Aplacados Commercial : application locale, sans serveur de données. */
"use strict";

const VERSION = "1.0.0";
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const pad = n => String(n).padStart(2, "0");
const JOUR = 86400000;

const STATUTS = ["Nouveau", "Attente fournisseur", "Devis envoyé", "Vendu", "Annulé"];
const ST_CLASS = { "Nouveau": "s-nouveau", "Attente fournisseur": "s-attente", "Devis envoyé": "s-devis", "Vendu": "s-vendu", "Annulé": "s-annule" };
const ALERTES = [[0, "À l'heure du rendez-vous"], [15, "15 minutes avant"], [30, "30 minutes avant"], [60, "1 heure avant"], [120, "2 heures avant"], [1440, "1 jour avant"]];
const DEFAULTS = { indicatif: "212", alerte: 60, icsMode: "A" };

const S = { clients: [], fournisseurs: [], rappels: [], settings: { ...DEFAULTS }, lastBackup: null,
            filtre: { q: "", statut: "", ville: "" }, urls: [] };

/* ---------- Dates ---------- */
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

/* ---------- Téléphone ---------- */
function numeroInter(tel) {
  let d = String(tel || "").replace(/[^\d+]/g, "");
  if (!d) return "";
  if (d.startsWith("+")) return d.slice(1);
  if (d.startsWith("00")) return d.slice(2);
  if (d.startsWith("0")) return S.settings.indicatif + d.slice(1);
  return d;
}
const telHref = tel => "tel:" + String(tel || "").replace(/[^\d+]/g, "");
const waHref = tel => "https://wa.me/" + numeroInter(tel);
function boutonsContact(tel, id, grand) {
  if (!tel) return "";
  const cls = grand ? "btn" : "ib";
  return `<a class="${cls} appel" href="${esc(telHref(tel))}" data-act="contact" data-type="Appel" data-id="${id || ""}">📞${grand ? " Appeler" : ""}</a>` +
         `<a class="${cls} wa" href="${esc(waHref(tel))}" target="_blank" rel="noopener" data-act="contact" data-type="WhatsApp" data-id="${id || ""}">💬${grand ? " WhatsApp" : ""}</a>`;
}

/* ---------- Données ---------- */
async function charger() {
  [S.clients, S.fournisseurs, S.rappels] = await Promise.all([DB.all("clients"), DB.all("fournisseurs"), DB.all("rappels")]);
  S.settings = { ...DEFAULTS, ...(await DB.getMeta("settings", {})) };
  S.lastBackup = await DB.getMeta("lastBackup", null);
}
const client = id => S.clients.find(c => c.id === id);
const fournisseur = id => S.fournisseurs.find(f => f.id === id);
const actif = c => c.statut !== "Vendu" && c.statut !== "Annulé";
const nonRepondus = () => S.clients.filter(c => !c.repondu && actif(c))
  .sort((a, b) => new Date(a.nonReponduDepuis || a.cree) - new Date(b.nonReponduDepuis || b.cree));
const rappelsDe = id => S.rappels.filter(r => r.clientId === id).sort((a, b) => new Date(a.quand) - new Date(b.quand));
const prochainRappel = id => rappelsDe(id).find(r => !r.fait);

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
  return `<div class="carte ${c.repondu ? "" : "nr"}" data-act="go" data-href="#/client/${c.id}">
    <div class="ci">
      <div class="cn">${esc(c.nom)}</div>
      <div class="cs">${esc([c.ville, c.produit].filter(Boolean).join(" · "))}</div>
      <div class="cb">${badge(c.statut)}${c.repondu ? "" : `<span class="badge rouge">Non répondu</span>`}</div>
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
    ${nr.length ? nr.slice(0, 5).map(carteClient).join("") + (nr.length > 5 ? `<button type="button" class="btn sec-btn" data-act="go" data-href="#/nonrepondus">Voir les ${nr.length} clients</button>` : "") : vide("Tous vos clients ont répondu.")}`;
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
    return [c.nom, c.ville, c.produit, c.couleur, c.notes].some(v => n(v).includes(nq));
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

function ecranClient(id) {
  const c = client(id);
  if (!c) return `<button type="button" class="retour" data-act="go" data-href="#/clients">‹ Clients</button>${vide("Client introuvable.")}`;
  const rs = rappelsDe(id);
  const fs = (c.fournisseurs || []).map(fournisseur).filter(Boolean);
  const info = (l, v) => v ? `<div class="info"><span>${l}</span><b>${esc(v)}</b></div>` : "";
  return `<button type="button" class="retour" data-act="retour">‹ Retour</button>
    <div class="fiche-tete">
      <h1 class="titre">${esc(c.nom)}</h1>
      <div class="cs">${esc([c.ville, c.tel].filter(Boolean).join(" · "))}</div>
    </div>
    <div class="duo">${c.tel ? boutonsContact(c.tel, c.id, true) : `<div class="vide">Pas de numéro de téléphone.</div>`}</div>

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

    <h2 class="sec">Demande <button type="button" class="lien" data-act="modifClient" data-id="${c.id}">Modifier</button></h2>
    <div class="bloc">
      ${info("Produit", c.produit)}${info("Couleur", c.couleur)}${info("Dimensions", c.dimensions)}${info("Surface", c.m2 ? c.m2 + " m²" : "")}
      ${fs.length ? `<div class="info"><span>Fournisseurs</span><b>${fs.map(f => `<a href="#/fournisseur/${f.id}">${esc(f.nom)}</a>`).join(", ")}</b></div>` : ""}
      ${!c.produit && !c.couleur && !c.dimensions && !c.m2 && !fs.length ? `<div class="cs">Aucun détail. Touchez « Modifier ».</div>` : ""}
    </div>

    <h2 class="sec">Photos</h2>
    <div class="photos" id="photos"><div class="cs">Chargement…</div></div>
    <label class="btn sec-btn">📷 Ajouter des photos<input id="ajoutPhoto" type="file" accept="image/*" multiple hidden data-id="${c.id}"></label>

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
        <div class="cs">${esc([c.ville, c.produit].filter(Boolean).join(" · "))}</div>
        <div class="cr retard">Sans réponse ${depuisTexte(c.nonReponduDepuis || c.cree)}</div></div>
      <div class="cact">${boutonsContact(c.tel, c.id)}<button type="button" class="ib ok" data-act="repondu" data-id="${c.id}" data-v="1" aria-label="Répondu">✓</button></div>
    </div>`).join("") : vide("Aucun client en attente de réponse 👍")}`;
}

function ecranFournisseurs() {
  const l = [...S.fournisseurs].sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  return `<h1 class="titre">Fournisseurs</h1>
    <button type="button" class="btn principal" data-act="nouveauFournisseur">＋ Nouveau fournisseur</button>
    ${l.length ? l.map(f => {
      const n = S.clients.filter(c => (c.fournisseurs || []).includes(f.id) && actif(c)).length;
      return `<div class="carte" data-act="go" data-href="#/fournisseur/${f.id}">
        <div class="ci"><div class="cn">${esc(f.nom)}</div>
          <div class="cs">${esc([f.produits, f.delai && "Délai : " + f.delai].filter(Boolean).join(" · "))}</div>
          ${n ? `<div class="cb"><span class="badge s-attente">${n} demande${n > 1 ? "s" : ""} en cours</span></div>` : ""}</div>
        <div class="cact">${boutonsContact(f.tel)}</div></div>`;
    }).join("") : vide("Aucun fournisseur pour l'instant.")}`;
}

function ecranFournisseur(id) {
  const f = fournisseur(id);
  if (!f) return `<button type="button" class="retour" data-act="go" data-href="#/fournisseurs">‹ Fournisseurs</button>${vide("Fournisseur introuvable.")}`;
  const lies = S.clients.filter(c => (c.fournisseurs || []).includes(id));
  const info = (l, v) => v ? `<div class="info"><span>${l}</span><b>${esc(v)}</b></div>` : "";
  return `<button type="button" class="retour" data-act="retour">‹ Retour</button>
    <h1 class="titre">${esc(f.nom)}</h1>
    <div class="duo">${f.tel ? boutonsContact(f.tel, "", true) : ""}</div>
    ${f.email ? `<a class="btn sec-btn" href="mailto:${esc(f.email)}">✉️ ${esc(f.email)}</a>` : ""}
    <h2 class="sec">Informations <button type="button" class="lien" data-act="modifFournisseur" data-id="${f.id}">Modifier</button></h2>
    <div class="bloc">${info("Contact", f.contact)}${info("Téléphone", f.tel)}${info("Produits", f.produits)}${info("Prix", f.prix)}${info("Délai", f.delai)}</div>
    ${f.notes ? `<h2 class="sec">Notes</h2><div class="bloc notes">${esc(f.notes)}</div>` : ""}
    <h2 class="sec">Demandes liées <span class="nb">${lies.length}</span></h2>
    ${lies.length ? lies.map(carteClient).join("") : vide("Aucune demande liée.<br>Liez un fournisseur depuis la fiche d'un client (Demande › Modifier).")}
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
    <button type="button" class="btn principal" data-act="sauvegarder">💾 Sauvegarde complète (avec photos)</button>
    <label class="btn sec-btn">📥 Restaurer une sauvegarde<input id="importFichier" type="file" accept=".json,application/json" hidden></label>
    <button type="button" class="btn sec-btn" data-act="csvClients">📊 Export Excel : clients</button>
    <button type="button" class="btn sec-btn" data-act="csvFournisseurs">📊 Export Excel : fournisseurs</button>

    <h2 class="sec">Réglages</h2>
    <label class="champ">Indicatif pour WhatsApp (numéros commençant par 0)
      <select id="regIndicatif">${opt("212", "+212 Maroc", st.indicatif)}${opt("33", "+33 France", st.indicatif)}${opt("34", "+34 Espagne", st.indicatif)}${opt("32", "+32 Belgique", st.indicatif)}</select></label>
    <label class="champ">Alerte par défaut des rappels
      <select id="regAlerte">${ALERTES.map(([v, t]) => opt(v, t, st.alerte)).join("")}</select></label>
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
    case "client": v.innerHTML = ecranClient(id); chargerPhotos(id); break;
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
  f.innerHTML = `<div class="f-tete"><button type="button" class="lien" data-act="fermer">Annuler</button><b>${esc(titre)}</b><span></span></div><div class="f-corps">${html}</div>`;
  document.body.appendChild(f);
  document.body.classList.add("bloque");
  if (monter) monter(f);
}
function fermerFeuille() { const f = $("#feuille"); if (f) f.remove(); document.body.classList.remove("bloque"); }
const valeurs = form => Object.fromEntries(new FormData(form).entries());

function formClient(c) {
  const nouveau = !c;
  c = c || { statut: "Nouveau", repondu: true, fournisseurs: [] };
  const villes = [...new Set(S.clients.map(x => x.ville).filter(Boolean))];
  const produits = [...new Set(S.clients.map(x => x.produit).filter(Boolean))];
  ouvrirFeuille(nouveau ? "Nouveau client" : "Modifier", `
    <form id="fClient" class="form">
      <label class="champ">Nom *<input name="nom" required value="${esc(c.nom)}" autocomplete="off"></label>
      <label class="champ">Téléphone<input name="tel" type="tel" inputmode="tel" value="${esc(c.tel)}" placeholder="06 12 34 56 78"></label>
      <label class="champ">Ville<input name="ville" list="dlVilles" value="${esc(c.ville)}" autocomplete="off"></label>
      <datalist id="dlVilles">${villes.map(v => `<option value="${esc(v)}">`).join("")}</datalist>
      <h2 class="sec">Demande</h2>
      <label class="champ">Produit<input name="produit" list="dlProduits" value="${esc(c.produit)}" placeholder="Ex. faux plafond, cloison…" autocomplete="off"></label>
      <datalist id="dlProduits">${produits.map(v => `<option value="${esc(v)}">`).join("")}</datalist>
      <label class="champ">Couleur<input name="couleur" value="${esc(c.couleur)}"></label>
      <label class="champ">Dimensions<input name="dimensions" value="${esc(c.dimensions)}" placeholder="Ex. 4 × 3,5 m"></label>
      <label class="champ">Surface (m²)<input name="m2" inputmode="decimal" value="${esc(c.m2)}"></label>
      <label class="champ">Statut<select name="statut">${STATUTS.map(s => `<option ${s === c.statut ? "selected" : ""}>${esc(s)}</option>`).join("")}</select></label>
      <label class="champ">Réponse du client<select name="repondu"><option value="1" ${c.repondu ? "selected" : ""}>Répondu</option><option value="0" ${c.repondu ? "" : "selected"}>Non répondu</option></select></label>
      ${S.fournisseurs.length ? `<div class="champ">Fournisseurs liés<div class="coches">${S.fournisseurs.map(f => `<label class="coche"><input type="checkbox" name="f_${f.id}" ${(c.fournisseurs || []).includes(f.id) ? "checked" : ""}> ${esc(f.nom)}</label>`).join("")}</div></div>` : ""}
      <label class="champ">Notes<textarea name="notes" rows="4">${esc(c.notes)}</textarea></label>
      <button class="btn principal">Enregistrer</button>
    </form>`, f => {
    $("#fClient", f).onsubmit = async e => {
      e.preventDefault();
      const v = valeurs(e.target), now = new Date().toISOString();
      const ancien = { ...c };
      Object.assign(c, {
        nom: v.nom.trim(), tel: v.tel.trim(), ville: v.ville.trim(), produit: v.produit.trim(), couleur: v.couleur.trim(),
        dimensions: v.dimensions.trim(), m2: v.m2.trim().replace(".", ","), statut: v.statut, notes: v.notes.trim(),
        repondu: v.repondu === "1", fournisseurs: S.fournisseurs.filter(x => v["f_" + x.id]).map(x => x.id)
      });
      if (nouveau) { c.id = uid(); c.cree = now; c.historique = []; historique(c, "Client créé"); if (!c.repondu) c.nonReponduDepuis = now; }
      else {
        if (ancien.statut !== c.statut) historique(c, `Statut : ${ancien.statut} → ${c.statut}`);
        if (ancien.repondu !== c.repondu) { historique(c, c.repondu ? "Marqué « Répondu »" : "Marqué « Non répondu »"); c.nonReponduDepuis = c.repondu ? null : now; }
      }
      await sauverClient(c);
      fermerFeuille();
      if (nouveau) location.hash = "#/client/" + c.id; else rendre(true);
      toast("Client enregistré ✓");
    };
  });
}

function formFournisseur(f) {
  const nouveau = !f; f = f || {};
  ouvrirFeuille(nouveau ? "Nouveau fournisseur" : "Modifier", `
    <form id="fFour" class="form">
      <label class="champ">Nom de l'entreprise *<input name="nom" required value="${esc(f.nom)}" autocomplete="off"></label>
      <label class="champ">Personne à contacter<input name="contact" value="${esc(f.contact)}"></label>
      <label class="champ">Téléphone<input name="tel" type="tel" inputmode="tel" value="${esc(f.tel)}"></label>
      <label class="champ">E-mail<input name="email" type="email" inputmode="email" value="${esc(f.email)}"></label>
      <label class="champ">Produits<textarea name="produits" rows="2" placeholder="Ex. plaques de plâtre, rails, isolant">${esc(f.produits)}</textarea></label>
      <label class="champ">Prix<textarea name="prix" rows="2" placeholder="Ex. plaque BA13 : 65 DH">${esc(f.prix)}</textarea></label>
      <label class="champ">Délai de livraison<input name="delai" value="${esc(f.delai)}" placeholder="Ex. 5 jours"></label>
      <label class="champ">Notes<textarea name="notes" rows="3">${esc(f.notes)}</textarea></label>
      <button class="btn principal">Enregistrer</button>
    </form>`, el => {
    $("#fFour", el).onsubmit = async e => {
      e.preventDefault();
      const v = valeurs(e.target);
      for (const k of ["nom", "contact", "tel", "email", "produits", "prix", "delai", "notes"]) f[k] = (v[k] || "").trim();
      if (nouveau) { f.id = uid(); f.cree = new Date().toISOString(); }
      await sauverFournisseur(f);
      fermerFeuille();
      if (nouveau) location.hash = "#/fournisseur/" + f.id; else rendre(true);
      toast("Fournisseur enregistré ✓");
    };
  });
}

function formRappel(c) {
  const demain = new Date(); demain.setDate(demain.getDate() + 1); demain.setHours(9, 0, 0, 0);
  ouvrirFeuille("Nouveau rappel", `
    <form id="fRap" class="form">
      <div class="cs">Client : <b>${esc(c.nom)}</b></div>
      <div class="puces raccourcis">
        <button type="button" class="puce" data-r="h1">Dans 1 h</button>
        <button type="button" class="puce" data-r="d9">Demain 9 h</button>
        <button type="button" class="puce" data-r="j3">Dans 3 jours</button>
        <button type="button" class="puce" data-r="s1">Dans 1 semaine</button>
      </div>
      <label class="champ">Date et heure<input name="quand" type="datetime-local" required value="${versInput(demain)}"></label>
      <label class="champ">Note<input name="note" placeholder="Ex. Relancer pour le devis" autocomplete="off"></label>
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
      const r = { id: uid(), clientId: c.id, quand: d.toISOString(), note: v.note.trim(), alerte: Number(v.alerte), fait: false, cree: new Date().toISOString() };
      await sauverRappel(r);
      historique(c, `Rappel prévu : ${quandTexte(r.quand)}${r.note ? " · " + r.note : ""}`);
      await sauverClient(c);
      rendre(true);
      ouvrirFeuille("Rappel enregistré ✓", `
        <p class="cs">Le rappel apparaît dans l'app. Pour recevoir une alerte sur l'iPhone, ajoutez-le aussi au Calendrier :</p>
        <button type="button" class="btn principal grand" data-act="rappelCal" data-id="${r.id}">📅 Ajouter au Calendrier iPhone</button>
        <button type="button" class="btn sec-btn" data-act="fermer">Plus tard</button>`);
    };
  });
}

/* ---------- Calendrier (.ics) ---------- */
function icsDate(d) { return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`; }
const icsEsc = s => String(s || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
function creerIcs({ uid: id, titre, description, debut, alerte }) {
  const fin = new Date(debut.getTime() + 30 * 60000);
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Aplacados//Commercial//FR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT", `UID:${id}@aplacados-commercial`, "DTSTAMP:" + icsDate(new Date()),
    "DTSTART:" + icsDate(debut), "DTEND:" + icsDate(fin),
    "SUMMARY:" + icsEsc(titre), "DESCRIPTION:" + icsEsc(description),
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
  const desc = [r.note, c.tel && "Tél : " + c.tel, c.produit && "Produit : " + c.produit, c.ville && "Ville : " + c.ville].filter(Boolean).join("\n");
  ouvrirIcs(creerIcs({ uid: r.id, titre: "Rappel : " + c.nom, description: desc, debut: new Date(r.quand), alerte: r.alerte ?? S.settings.alerte }),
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
const blobVersB64 = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1]); r.onerror = () => rej(r.error); r.readAsDataURL(b); });
function b64VersBlob(b64, type) { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Blob([u], { type: type || "image/jpeg" }); }
const taille = o => o > 1048576 ? (o / 1048576).toFixed(1).replace(".", ",") + " Mo" : Math.max(1, Math.round(o / 1024)) + " Ko";

async function preparerSauvegarde() {
  toast("Préparation de la sauvegarde…", 20000);
  const photos = [];
  for (const p of await DB.all("photos")) photos.push({ id: p.id, clientId: p.clientId, date: p.date, type: p.blob.type, data: await blobVersB64(p.blob) });
  const data = { app: "aplacados-commercial", format: 1, version: VERSION, exporte: new Date().toISOString(),
    settings: S.settings, clients: S.clients, fournisseurs: S.fournisseurs, rappels: S.rappels, photos };
  const file = new File([JSON.stringify(data)], `aplacados-sauvegarde-${tampon()}.json`, { type: "application/json" });
  toast("Sauvegarde prête ✓");
  ouvrirFeuille("Sauvegarde prête", `
    <div class="bloc"><div class="cs">${S.clients.length} clients · ${S.fournisseurs.length} fournisseurs · ${photos.length} photos · ${taille(file.size)}</div></div>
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
  if (!confirm(`Restaurer la sauvegarde du ${quand} ?\n\n${d.clients.length} clients, ${(d.fournisseurs || []).length} fournisseurs, ${(d.photos || []).length} photos.\n\n⚠️ Toutes les données actuelles de l'app seront remplacées.`)) return;
  try {
    toast("Restauration…", 20000);
    d.photos = (d.photos || []).map(p => ({ id: p.id, clientId: p.clientId, date: p.date, blob: b64VersBlob(p.data, p.type) }));
    d.settings = { ...DEFAULTS, ...(d.settings || {}) };
    await DB.replaceAll(d);
    await charger();
    location.hash = "#/aujourdhui"; rendre(false);
    toast("Sauvegarde restaurée ✓");
  } catch (e) { console.error(e); alert("La restauration a échoué. Vos données actuelles n'ont pas été modifiées."); }
}

function csv(lignes) {
  const cel = v => { const s = String(v ?? ""); return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return "\uFEFF" + lignes.map(l => l.map(cel).join(";")).join("\r\n");
}
function exporterClients() {
  const l = [["Nom", "Téléphone", "Ville", "Statut", "Réponse", "Produit", "Couleur", "Dimensions", "Surface m²", "Fournisseurs", "Prochain rappel", "Notes", "Créé le", "Modifié le"]];
  for (const c of [...S.clients].sort((a, b) => a.nom.localeCompare(b.nom, "fr"))) {
    const pr = prochainRappel(c.id);
    l.push([c.nom, c.tel, c.ville, c.statut, c.repondu ? "Répondu" : "Non répondu", c.produit, c.couleur, c.dimensions, c.m2,
      (c.fournisseurs || []).map(fournisseur).filter(Boolean).map(f => f.nom).join(", "),
      pr ? new Date(pr.quand).toLocaleString("fr-FR") : "", c.notes, c.cree ? dateCourte(c.cree) : "", c.maj ? dateCourte(c.maj) : ""]);
  }
  partagerOuTelecharger(new File([csv(l)], `aplacados-clients-${tampon()}.csv`, { type: "text/csv" }));
}
function exporterFournisseurs() {
  const l = [["Nom", "Contact", "Téléphone", "E-mail", "Produits", "Prix", "Délai", "Demandes liées", "Notes"]];
  for (const f of [...S.fournisseurs].sort((a, b) => a.nom.localeCompare(b.nom, "fr")))
    l.push([f.nom, f.contact, f.tel, f.email, f.produits, f.prix, f.delai,
      S.clients.filter(c => (c.fournisseurs || []).includes(f.id)).map(c => c.nom).join(", "), f.notes]);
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
const A = {
  go: el => { location.hash = el.dataset.href; },
  retour: () => { if (history.length > 1) history.back(); else location.hash = "#/clients"; },
  fermer: () => { const f = $("#feuille"); if (f && f.dataset.url) URL.revokeObjectURL(f.dataset.url); fermerFeuille(); },
  contact: async el => {
    const c = client(el.dataset.id); if (!c) return;
    historique(c, el.dataset.type === "Appel" ? "Appel" : "Message WhatsApp");
    c.dernierContact = new Date().toISOString();
    await sauverClient(c);
  },
  nouveauClient: () => formClient(null),
  modifClient: el => formClient(client(el.dataset.id)),
  supprClient: async el => {
    const c = client(el.dataset.id);
    if (!c || !confirm(`Supprimer définitivement ${c.nom} (avec ses photos et rappels) ?`)) return;
    await DB.del("clients", c.id); await DB.delByIndex("photos", "clientId", c.id); await DB.delByIndex("rappels", "clientId", c.id);
    S.clients = S.clients.filter(x => x.id !== c.id); S.rappels = S.rappels.filter(r => r.clientId !== c.id);
    location.hash = "#/clients"; toast("Client supprimé");
  },
  repondu: async el => {
    const c = client(el.dataset.id), v = el.dataset.v === "1";
    if (!c || c.repondu === v) return;
    c.repondu = v; c.nonReponduDepuis = v ? null : new Date().toISOString();
    historique(c, v ? "Marqué « Répondu »" : "Marqué « Non répondu »");
    await sauverClient(c); rendre(true);
  },
  statut: async el => {
    const c = client(el.dataset.id), v = el.dataset.v;
    if (!c || c.statut === v) return;
    historique(c, `Statut : ${c.statut} → ${v}`); c.statut = v;
    await sauverClient(c); rendre(true);
  },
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
  supprPhoto: async el => { if (!confirm("Supprimer cette photo ?")) return; await DB.del("photos", el.dataset.id); A.fermer(); rendre(true); },
  nouveauFournisseur: () => formFournisseur(null),
  modifFournisseur: el => formFournisseur(fournisseur(el.dataset.id)),
  supprFournisseur: async el => {
    const f = fournisseur(el.dataset.id);
    if (!f || !confirm(`Supprimer le fournisseur ${f.nom} ?`)) return;
    await DB.del("fournisseurs", f.id); S.fournisseurs = S.fournisseurs.filter(x => x.id !== f.id);
    for (const c of S.clients.filter(c => (c.fournisseurs || []).includes(f.id))) { c.fournisseurs = c.fournisseurs.filter(x => x !== f.id); await sauverClient(c); }
    location.hash = "#/fournisseurs"; toast("Fournisseur supprimé");
  },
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
  const t = e.target;
  if (t.id === "filtreVille") { S.filtre.ville = t.value; $("#liste").innerHTML = listeClients(); }
  else if (t.id === "ajoutPhoto") ajouterPhotos(t);
  else if (t.id === "importFichier") restaurer(t);
  else if (t.id === "regIndicatif") { S.settings.indicatif = t.value; await sauverReglages(); toast("Enregistré ✓"); }
  else if (t.id === "regAlerte") { S.settings.alerte = Number(t.value); await sauverReglages(); toast("Enregistré ✓"); }
  else if (t.id === "regIcs") { S.settings.icsMode = t.value; await sauverReglages(); toast("Enregistré ✓"); }
});

/* ---------- Démarrage ---------- */
(async function demarrer() {
  try { await charger(); }
  catch (e) { $("#vue").innerHTML = vide("Impossible d'ouvrir le stockage de l'iPhone. Fermez et rouvrez l'app."); console.error(e); return; }
  rendre(false);
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  // Rafraîchit l'écran « Aujourd'hui » quand on revient dans l'app
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !$("#feuille")) rendre(true); });

  if ("serviceWorker" in navigator) {
    try {
      const avaitControleur = !!navigator.serviceWorker.controller;
      const reg = await navigator.serviceWorker.register("sw.js");
      const proposer = w => {
        const b = $("#maj"); b.hidden = false;
        b.onclick = () => w.postMessage("activer");
      };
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
