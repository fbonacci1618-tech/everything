"use client";
import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import type { Statut } from "@/lib/types";
import { STATUT_STYLE, cx, initiales } from "@/lib/utils";

/* Le triangle du logo APLACADOS : contour foncé (blanc en mode sombre), intérieur turquoise. */
export function Logo({ taille = "md", className }: { taille?: "sm" | "md" | "lg"; className?: string }) {
  const h = taille === "lg" ? "h-[88px]" : taille === "md" ? "h-14" : "h-9";
  return (
    <svg viewBox="-6 -14 193 152" role="img" aria-label="APLACADOS" className={cx(h, "w-auto select-none text-[#111827] dark:text-white", className)}>
      <polygon points="90.5,8 7,126 174,126" fill="#73CDD6" stroke="currentColor" strokeWidth="11" strokeLinejoin="miter" />
    </svg>
  );
}

export function PastilleStatut({ statut, className }: { statut: Statut; className?: string }) {
  const s = STATUT_STYLE[statut];
  return <span className={cx("pastille-statut", s.classe, className)}><i style={{ background: s.point }} />{statut}</span>;
}

export function Avatar({ nom, taille = 44 }: { nom: string; taille?: number }) {
  return <div className="avatar shrink-0" style={{ width: taille, height: taille, fontSize: taille * 0.36 }}>{initiales(nom)}</div>;
}

export function Feuille({ ouverte, onFermer, titre, children, action }: { ouverte: boolean; onFermer: () => void; titre: string; children: ReactNode; action?: ReactNode }) {
  useEffect(() => {
    if (!ouverte) return;
    const y = window.scrollY, b = document.body.style;
    b.position = "fixed"; b.top = `-${y}px`; b.left = "0"; b.right = "0";
    const echap = (e: KeyboardEvent) => { if (e.key === "Escape") onFermer(); };
    window.addEventListener("keydown", echap);
    return () => { b.position = ""; b.top = ""; b.left = ""; b.right = ""; window.scrollTo(0, y); window.removeEventListener("keydown", echap); };
  }, [ouverte, onFermer]);
  if (!ouverte || typeof document === "undefined") return null;
  return createPortal(
    <>
      <div className="voile" onClick={onFermer} />
      <div className="feuille verre-fort" role="dialog" aria-modal="true" aria-label={titre}>
        <div className="feuille-poignee" />
        <div className="flex items-center gap-2 px-4 pt-2 pb-2">
          <button className="btn btn-verre btn-rond" onClick={onFermer} aria-label="Fermer"><X size={20} /></button>
          <h2 className="flex-1 text-center text-[17px] font-bold truncate">{titre}</h2>
          <div className="w-11 flex justify-end">{action}</div>
        </div>
        <div className="feuille-corps">{children}</div>
      </div>
    </>, document.body);
}

export function Champ({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return <label className={cx("block", className)}><span className="champ-label">{label}</span>{children}</label>;
}

export function Vide({ icone, titre, texte, action }: { icone: ReactNode; titre: string; texte?: string; action?: ReactNode }) {
  return (
    <div className="verre carte px-6 py-9 text-center entre">
      <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-full bg-[var(--verre-ligne)] t2">{icone}</div>
      <div className="font-bold text-[17px]">{titre}</div>
      {texte && <p className="t2 mt-1 text-[15px]">{texte}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function EnTete({ titre, sousTitre, droite }: { titre: string; sousTitre?: string; droite?: ReactNode }) {
  return (
    <header className="mb-5 flex items-end justify-between gap-3 entre">
      <div className="min-w-0">
        {sousTitre && <div className="t2 text-[15px] font-medium first-letter:uppercase">{sousTitre}</div>}
        <h1 className="grand-titre truncate">{titre}</h1>
      </div>
      {droite}
    </header>
  );
}
