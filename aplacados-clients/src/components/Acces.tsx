"use client";
import { Loader2, Database } from "lucide-react";
import { Logo } from "./ui";

function Cadre({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-dvh flex flex-col items-center justify-center px-5 py-10">
      <div className="w-full max-w-[400px] entre">
        <div className="flex justify-center mb-7"><Logo taille="lg" /></div>
        <div className="verre-fort carte p-6">{children}</div>
        <p className="t3 text-center text-[12.5px] mt-6">APLACADOS CLIENTS · Gestion de la relation client</p>
      </div>
    </main>
  );
}

export function ErreurStockage() {
  return (
    <Cadre>
      <div className="flex items-center gap-3 mb-2"><Database size={22} /><h1 className="text-[22px] font-extrabold tracking-tight">Stockage indisponible</h1></div>
      <p className="t2 text-[15px]">Safari bloque l'enregistrement des données (navigation privée ?). Ouvrez l'app depuis l'icône de l'écran d'accueil, ou désactivez la navigation privée.</p>
      <button className="btn btn-principal w-full mt-5" onClick={() => location.reload()}>Réessayer</button>
    </Cadre>
  );
}

export function Demarrage() {
  return (
    <main className="min-h-dvh grid place-items-center"><div className="flex flex-col items-center gap-5 entre"><Logo taille="lg" /><Loader2 className="animate-spin t3" /></div></main>
  );
}
