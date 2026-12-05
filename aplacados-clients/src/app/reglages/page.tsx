"use client";
import { useEffect, useState } from "react";
import { Bell, Database, Download, LogOut, Moon, RefreshCw, Smartphone, UserRound } from "lucide-react";
import { backend, configModifiable, enregistrerConfig } from "@/lib/backend";
import { useStore } from "@/lib/store";
import { csvClients, cx, partagerFichier } from "@/lib/utils";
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
  const { user, clients, activites, recharger, synchro, toast, reconfigurer } = useStore();
  const [theme, setTheme] = useState("auto");
  const [notif, setNotif] = useState<string>("default");
  const [standalone, setStandalone] = useState(false);
  useEffect(() => {
    setTheme(localStorage.getItem("aplacados-theme") || "auto");
    setNotif("Notification" in window ? Notification.permission : "indisponible");
    setStandalone(matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
  }, []);

  const changerTheme = (t: string) => { localStorage.setItem("aplacados-theme", t); setTheme(t); appliquerTheme(); };
  const activerNotif = async () => {
    if (!("Notification" in window)) return toast("Installez d'abord l'app sur l'écran d'accueil pour activer les notifications.", "erreur");
    const r = await Notification.requestPermission(); setNotif(r);
    toast(r === "granted" ? "Notifications activées ✓" : "Notifications refusées", r === "granted" ? "ok" : "erreur");
  };
  const exporter = () => partagerFichier(`aplacados-clients-${new Date().toISOString().slice(0, 10)}.csv`, csvClients(clients, activites), "text/csv");
  const deconnexion = async () => { if (confirm("Se déconnecter ?")) await backend()?.deconnexion(); };

  return (
    <div>
      <EnTete titre="Réglages" />
      <div className="verre-fort carte mb-6 flex items-center gap-4 p-4 entre">
        <div className="grid h-14 w-14 place-items-center rounded-full bg-[var(--verre-ligne)]"><UserRound size={26} /></div>
        <div className="min-w-0"><div className="font-bold text-[17px]">Mon compte</div><div className="t2 truncate text-[14.5px]">{user?.email}</div></div>
      </div>

      <h2 className="titre-section mb-2.5 px-1">Données</h2>
      <section className="verre carte mb-6 overflow-hidden">
        <Ligne icone={<RefreshCw size={18} className={synchro ? "animate-spin" : ""} />} titre="Synchroniser maintenant" sous={`${clients.length} clients · ${activites.length} notes et activités`} onClick={() => recharger().then(() => toast("Données à jour ✓"))} />
        <Ligne icone={<Download size={18} />} titre="Exporter vers Excel" sous="Tous les clients (fichier CSV)" onClick={exporter} />
      </section>

      <h2 className="titre-section mb-2.5 px-1">Affichage et alertes</h2>
      <section className="verre carte mb-6 overflow-hidden">
        <Ligne icone={<Moon size={18} />} titre="Apparence" droite={
          <select className="champ !min-h-[38px] !w-auto !py-1.5 !text-[15px]" value={theme} onChange={e => changerTheme(e.target.value)} aria-label="Apparence">
            <option value="auto">Automatique</option><option value="clair">Clair</option><option value="sombre">Sombre</option>
          </select>} />
        <Ligne icone={<Bell size={18} />} titre="Notifications de relance"
          sous={notif === "granted" ? "Activées" : notif === "denied" ? "Refusées (Réglages de l'iPhone › Notifications)" : "Alerte quand une relance arrive, app ouverte"}
          onClick={notif === "granted" ? undefined : activerNotif} droite={notif === "granted" ? <span className="text-[var(--vert)] font-semibold text-[14px]">✓</span> : undefined} />
      </section>

      {!standalone && (
        <>
          <h2 className="titre-section mb-2.5 px-1">Installer sur l'iPhone</h2>
          <section className="verre carte mb-6 p-4 text-[15px] leading-relaxed">
            <div className="mb-2 flex items-center gap-2 font-bold"><Smartphone size={18} />Ajouter à l'écran d'accueil</div>
            <ol className="t2 list-decimal space-y-1 pl-5">
              <li>Ouvrez cette page dans <b>Safari</b>.</li>
              <li>Touchez le bouton <b>Partager</b> (carré avec une flèche).</li>
              <li>Choisissez <b>« Sur l'écran d'accueil »</b> puis <b>Ajouter</b>.</li>
              <li>Ouvrez l'app depuis la nouvelle icône et connectez-vous.</li>
            </ol>
          </section>
        </>
      )}

      <section className="verre carte mb-6 overflow-hidden">
        {configModifiable() && process.env.NEXT_PUBLIC_DEMO !== "1" && (
          <Ligne icone={<Database size={18} />} titre="Changer de base Supabase" onClick={() => { if (confirm("Changer la connexion à la base ?")) { enregistrerConfig(null); reconfigurer(); } }} />
        )}
        <Ligne icone={<LogOut size={18} />} titre="Se déconnecter" onClick={deconnexion} rouge />
      </section>

      <div className="flex flex-col items-center gap-2 pt-2 pb-4"><Logo taille="sm" /><div className="t3 text-[12.5px]">APLACADOS CLIENTS · version 1.0</div></div>
    </div>
  );
}
