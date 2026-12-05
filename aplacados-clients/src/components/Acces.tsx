"use client";
import { useState } from "react";
import { Eye, EyeOff, Loader2, Lock, Mail, Database } from "lucide-react";
import { backend, enregistrerConfig, testerConfig } from "@/lib/backend";
import { useStore } from "@/lib/store";
import { BASE } from "@/lib/utils";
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

export function Connexion() {
  const [email, setEmail] = useState("");
  const [mdp, setMdp] = useState("");
  const [voir, setVoir] = useState(false);
  const [charge, setCharge] = useState(false);
  const [erreur, setErreur] = useState("");
  const [oubli, setOubli] = useState(false);
  const [envoye, setEnvoye] = useState(false);

  const soumettre = async (e: React.FormEvent) => {
    e.preventDefault(); setErreur(""); setCharge(true);
    try {
      if (oubli) { await backend()!.motDePasseOublie(email, location.origin + BASE + "/"); setEnvoye(true); }
      else await backend()!.connexion(email, mdp);
    } catch (err) { setErreur((err as Error).message); } finally { setCharge(false); }
  };

  return (
    <Cadre>
      <h1 className="text-[24px] font-extrabold tracking-tight">{oubli ? "Mot de passe oublié" : "Bienvenue"}</h1>
      <p className="t2 mt-1 mb-5 text-[15px]">{oubli ? "Recevez un lien par e-mail pour choisir un nouveau mot de passe." : "Connectez-vous pour accéder à vos clients."}</p>
      {envoye ? (
        <div className="rounded-2xl bg-[rgba(18,162,111,0.1)] p-4 text-[15px] text-[var(--vert)] font-semibold">E-mail envoyé. Ouvrez le lien reçu depuis cet iPhone.</div>
      ) : (
        <form onSubmit={soumettre} className="space-y-4">
          <Champ label="Adresse e-mail">
            <div className="relative"><Mail size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 t3" />
              <input className="champ pl-10" type="email" inputMode="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} placeholder="vous@exemple.com" /></div>
          </Champ>
          {!oubli && (
            <Champ label="Mot de passe">
              <div className="relative"><Lock size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 t3" />
                <input className="champ pl-10 pr-12" type={voir ? "text" : "password"} autoComplete="current-password" required value={mdp} onChange={e => setMdp(e.target.value)} placeholder="••••••••" />
                <button type="button" className="absolute right-1 top-1/2 -translate-y-1/2 btn btn-lien" onClick={() => setVoir(!voir)} aria-label={voir ? "Masquer" : "Afficher"}>{voir ? <EyeOff size={18} /> : <Eye size={18} />}</button>
              </div>
            </Champ>
          )}
          {erreur && <div className="rounded-xl bg-[rgba(229,72,77,0.1)] px-3.5 py-2.5 text-[14.5px] font-semibold text-[var(--rouge)]">{erreur}</div>}
          <button className="btn btn-principal w-full" disabled={charge}>{charge && <Loader2 size={18} className="animate-spin" />}{oubli ? "Envoyer le lien" : "Se connecter"}</button>
        </form>
      )}
      <button className="btn btn-lien w-full mt-2" onClick={() => { setOubli(!oubli); setErreur(""); setEnvoye(false); }}>{oubli ? "Retour à la connexion" : "Mot de passe oublié ?"}</button>
    </Cadre>
  );
}

export function NouveauMotDePasse() {
  const { toast, recharger, reconfigurer } = useStore();
  const [mdp, setMdp] = useState(""); const [charge, setCharge] = useState(false); const [erreur, setErreur] = useState("");
  const soumettre = async (e: React.FormEvent) => {
    e.preventDefault(); setErreur("");
    if (mdp.length < 8) return setErreur("8 caractères minimum.");
    setCharge(true);
    try { await backend()!.nouveauMotDePasse(mdp); toast("Mot de passe modifié ✓"); reconfigurer(); await recharger(); }
    catch (err) { setErreur((err as Error).message); } finally { setCharge(false); }
  };
  return (
    <Cadre>
      <h1 className="text-[24px] font-extrabold tracking-tight mb-4">Nouveau mot de passe</h1>
      <form onSubmit={soumettre} className="space-y-4">
        <Champ label="Nouveau mot de passe (8 caractères minimum)"><input className="champ" type="password" autoComplete="new-password" value={mdp} onChange={e => setMdp(e.target.value)} /></Champ>
        {erreur && <div className="text-[14.5px] font-semibold text-[var(--rouge)]">{erreur}</div>}
        <button className="btn btn-principal w-full" disabled={charge}>{charge && <Loader2 size={18} className="animate-spin" />}Enregistrer</button>
      </form>
    </Cadre>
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
    </Cadre>
  );
}

export function Demarrage() {
  return (
    <main className="min-h-dvh grid place-items-center"><div className="flex flex-col items-center gap-5 entre"><Logo taille="lg" /><Loader2 className="animate-spin t3" /></div></main>
  );
}
