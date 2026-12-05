"use client";
import { useState } from "react";
import { Loader2, Database, ShieldAlert } from "lucide-react";
import { enregistrerConfig, testerConfig } from "@/lib/backend";
import { useStore } from "@/lib/store";
import { Champ, Logo } from "./ui";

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

export function Configuration() {
  const { reconfigurer } = useStore();
  const [url, setUrl] = useState(""); const [cle, setCle] = useState("");
  const [charge, setCharge] = useState(false); const [erreur, setErreur] = useState("");
  const soumettre = async (e: React.FormEvent) => {
    e.preventDefault(); setErreur(""); setCharge(true);
    try { const cfg = { url: url.trim().replace(/\/$/, ""), cle: cle.trim() }; await testerConfig(cfg); enregistrerConfig(cfg); reconfigurer(); }
    catch (err) { setErreur((err as Error).message); } finally { setCharge(false); }
  };
  return (
    <Cadre>
      <div className="flex items-center gap-3 mb-2"><Database size={22} /><h1 className="text-[22px] font-extrabold tracking-tight">Connexion à la base</h1></div>
      <p className="t2 mb-5 text-[15px]">Une seule fois : collez l'adresse et la clé « anon public » de votre projet Supabase (Project Settings › API).</p>
      <form onSubmit={soumettre} className="space-y-4">
        <Champ label="Project URL"><input className="champ" inputMode="url" autoCapitalize="off" autoCorrect="off" required value={url} onChange={e => setUrl(e.target.value)} placeholder="https://xxxx.supabase.co" /></Champ>
        <Champ label="Clé anon public"><textarea className="champ !min-h-[90px] font-mono text-[13px]" autoCapitalize="off" autoCorrect="off" spellCheck={false} required value={cle} onChange={e => setCle(e.target.value)} placeholder="eyJhbGciOi…" /></Champ>
        {erreur && <div className="rounded-xl bg-[rgba(229,72,77,0.1)] px-3.5 py-2.5 text-[14.5px] font-semibold text-[var(--rouge)]">{erreur}</div>}
        <button className="btn btn-principal w-full" disabled={charge}>{charge && <Loader2 size={18} className="animate-spin" />}Connecter</button>
      </form>
      <p className="t2 mt-4 flex gap-2 text-[13px] leading-snug"><ShieldAlert size={16} className="shrink-0 mt-0.5" />Pas de mot de passe : ne partagez jamais cette adresse ni cette clé. Elles restent uniquement sur cet appareil.</p>
    </Cadre>
  );
}

export function Demarrage() {
  return (
    <main className="min-h-dvh grid place-items-center"><div className="flex flex-col items-center gap-5 entre"><Logo taille="lg" /><Loader2 className="animate-spin t3" /></div></main>
  );
}
