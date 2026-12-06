"use client";
import { useEffect, useState } from "react";
import { Bell, Download, Maximize, MessageCircle, Moon, Save, Smartphone, Upload } from "lucide-react";
import { useStore } from "@/lib/store";
import { CLE_WHATSAPP, appWhatsApp, csvClients, cx, estInstallee, ilYa, partagerFichier, type AppWhatsApp } from "@/lib/utils";
import { appliquerTheme } from "@/components/Coque";
import { EnTete, Logo } from "@/components/ui";

function Ligne({ icone, titre, sous, droite, onClick, rouge }: { icone: React.ReactNode; titre: string; sous?: string; droite?: React.ReactNode; onClick?: () => void; rouge?: boolean }) {
  const C = onClick ? "button" : "div";
  return (
    <C onClick={onClick} className={cx("ligne flex w-full items-center gap-3 px-4 py-3.5 text-left", onClick && "appui", rouge && "text-[var(--rouge)]")}>
      <div className={cx("grid h-9 w-9 shrink-0 place-items-center rounded-xl", rouge ? "bg-[rgba(229,72,77,0.1)]" : "bg-[var(--verre-ligne)]")}>{icone}</div>
      <div className="min-w-0 flex-1"><div className="font-semibold">{titre}</div>{sous && <div className="t2 truncate text-[13.5px]">{sous}</div>}</div>
      {droite}
    </C>
  );
}

export default function Reglages() {
  const { clients, activites, toast, sauvegarder, restaurer, derniereSauvegarde, sauvegardeEnRetard } = useStore();
  const [theme, setTheme] = useState("auto");
  const [wa, setWa] = useState<AppWhatsApp>("business");
  const [notif, setNotif] = useState<string>("default");
  const [standalone, setStandalone] = useState(false);
  const [pleinEcranDispo, setPleinEcranDispo] = useState(false);
  const [pleinEcran, setPleinEcran] = useState(false);
  const basculerPleinEcran = async () => {
    if (standalone && !pleinEcranDispo) return toast("L'app est déjà en plein écran ✓");
    if (pleinEcranDispo) {
      try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); }
      catch { toast("Plein écran refusé par le navigateur", "erreur"); }
      return;
    }
    document.getElementById("installer")?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  useEffect(() => {
    setTheme(localStorage.getItem("aplacados-theme") || "auto");
    setWa(appWhatsApp());
    setNotif("Notification" in window ? Notification.permission : "indisponible");
    setStandalone(estInstallee());
    setPleinEcranDispo(!!document.fullscreenEnabled);
    const maj = () => setPleinEcran(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", maj); return () => document.removeEventListener("fullscreenchange", maj);
  }, []);

  const changerTheme = (t: string) => { localStorage.setItem("aplacados-theme", t); setTheme(t); appliquerTheme(); };
  const activerNotif = async () => {
    if (!("Notification" in window)) return toast("Installez d'abord l'app sur l'écran d'accueil pour activer les notifications.", "erreur");
    const r = await Notification.requestPermission(); setNotif(r);
    toast(r === "granted" ? "Notifications activées ✓" : "Notifications refusées", r === "granted" ? "ok" : "erreur");
  };
  const exporter = () => partagerFichier(`aplacados-clients-${new Date().toISOString().slice(0, 10)}.csv`, csvClients(clients, activites), "text/csv");

  return (
    <div>
      <EnTete titre="Réglages" />
      <h2 className="titre-section mb-2.5 px-1">Sauvegarde</h2>
      <section className="verre carte mb-2 overflow-hidden">
        <Ligne icone={<Save size={18} />} titre="Sauvegarder maintenant"
          sous={derniereSauvegarde ? `Dernière : ${ilYa(derniereSauvegarde)}` : "Jamais sauvegardé"} onClick={sauvegarder}
          droite={sauvegardeEnRetard ? <span className="compteur !static">!</span> : <span className="text-[var(--vert)] font-semibold text-[14px]">✓</span>} />
        <label className="ligne appui flex w-full cursor-pointer items-center gap-3 px-4 py-3.5 text-left">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--verre-ligne)]"><Upload size={18} /></div>
          <div className="min-w-0 flex-1"><div className="font-semibold">Restaurer une sauvegarde</div><div className="t2 truncate text-[13.5px]">Remplace les données de cet appareil</div></div>
          <input type="file" accept=".json,application/json" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) restaurer(f); }} />
        </label>
        <Ligne icone={<Download size={18} />} titre="Exporter vers Excel" sous="Liste des clients (fichier CSV)" onClick={exporter} />
      </section>
      <p className="t2 mb-6 px-1 text-[13px] leading-snug">
        {clients.length} clients · {activites.length} notes. Les données sont enregistrées uniquement sur cet iPhone.
        Chaque semaine, touchez « Sauvegarder » et enregistrez le fichier dans <b>Fichiers › iCloud Drive</b> ou envoyez-le-vous par WhatsApp/e-mail.
        Supprimer l'icône de l'app efface les données : sauvegardez avant.
      </p>

      <h2 className="titre-section mb-2.5 px-1">Affichage et alertes</h2>
      <section className="verre carte mb-6 overflow-hidden">
        <Ligne icone={<Moon size={18} />} titre="Apparence" droite={
          <select className="champ !min-h-[38px] !w-auto !py-1.5 !text-[15px]" value={theme} onChange={e => changerTheme(e.target.value)} aria-label="Apparence">
            <option value="auto">Automatique</option><option value="clair">Clair</option><option value="sombre">Sombre</option>
          </select>} />
        <Ligne icone={<MessageCircle size={18} />} titre="WhatsApp" droite={
          <select className="champ !min-h-[38px] !w-auto !py-1.5 !text-[15px]" value={wa} aria-label="Application WhatsApp"
            onChange={e => { const v = e.target.value as AppWhatsApp; localStorage.setItem(CLE_WHATSAPP, v); setWa(v); toast(v === "business" ? "WhatsApp Business ✓" : "WhatsApp ✓"); }}>
            <option value="business">Business</option><option value="normal">Normal</option>
          </select>} />
        <Ligne icone={<Maximize size={18} />} titre="Plein écran"
          sous={pleinEcran || (standalone && !pleinEcranDispo) ? "Activé" : pleinEcranDispo ? "Masquer les barres du navigateur" : "Ajoutez l'app à l'écran d'accueil (voir ci-dessous)"}
          onClick={basculerPleinEcran}
          droite={pleinEcran || (standalone && !pleinEcranDispo) ? <span className="text-[var(--vert)] font-semibold text-[14px]">✓</span> : undefined} />
        <Ligne icone={<Bell size={18} />} titre="Notifications de relance"
          sous={notif === "granted" ? "Activées" : notif === "denied" ? "Refusées (Réglages de l'iPhone › Notifications)" : "Alerte quand une relance arrive, app ouverte"}
          onClick={notif === "granted" ? undefined : activerNotif} droite={notif === "granted" ? <span className="text-[var(--vert)] font-semibold text-[14px]">✓</span> : undefined} />
      </section>

      {!standalone && (
        <>
          <h2 className="titre-section mb-2.5 px-1">Plein écran sur l'iPhone</h2>
          <section id="installer" className="verre carte mb-6 p-4 text-[15px] leading-relaxed">
            <div className="mb-2 flex items-center gap-2 font-bold"><Smartphone size={18} />Ajouter à l'écran d'accueil</div>
            <ol className="t2 list-decimal space-y-1 pl-5">
              <li>Ouvrez cette page dans <b>Safari</b>.</li>
              <li>Touchez le bouton <b>Partager</b> (carré avec une flèche).</li>
              <li>Choisissez <b>« Sur l'écran d'accueil »</b> puis <b>Ajouter</b>.</li>
              <li>Ouvrez l'app depuis la nouvelle icône : elle s'affiche en plein écran, sans les barres de Safari.</li>
            </ol>
          </section>
        </>
      )}


      <div className="flex flex-col items-center gap-2 pt-2 pb-4"><Logo taille="sm" /><div className="t3 text-[12.5px]">APLACADOS CLIENTS · version 2.0</div></div>
    </div>
  );
}
