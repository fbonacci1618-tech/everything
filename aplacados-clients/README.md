# APLACADOS CLIENTS

Application web (PWA) de gestion de la relation client pour APLACADOS : clients, notes personnelles,
historique des contacts et relances. Conçue pour l'iPhone (Safari, « Sur l'écran d'accueil »), utilisable aussi sur tablette et ordinateur.

- **Interface** : Next.js (export statique) + Tailwind CSS, style « verre » inspiré d'iOS, français.
- **Données** : Supabase (PostgreSQL + authentification + temps réel). Chaque utilisateur ne voit que ses données (Row Level Security).
- **Hébergement** : GitHub Pages, dossier `docs/clients` → https://fbonacci1618-tech.github.io/everything/clients/

## Mise en place de la base (une seule fois)

1. Créer un projet sur https://supabase.com (offre gratuite).
2. **SQL Editor** › nouvelle requête › coller le contenu de `supabase/schema.sql` › **Run**.
3. **Authentication › Users › Add user** : créer votre compte (cocher « Auto Confirm User »).
4. **Authentication › Sign In / Providers** : désactiver « Allow new users to sign up ».
5. **Authentication › URL Configuration** : Site URL = `https://fbonacci1618-tech.github.io/everything/clients/`.
6. **Project Settings › API** : copier *Project URL* et la clé *anon public*.
   - soit les coller dans l'écran « Connexion à la base » de l'app ;
   - soit les mettre dans `.env.production.local` (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`) puis recompiler.

La clé *anon public* peut être publique : la sécurité repose sur la connexion et les règles RLS.
Ne jamais utiliser la clé *service_role* ni le mot de passe de la base dans l'application.

## Développement

```bash
npm install
NEXT_PUBLIC_DEMO=1 NEXT_PUBLIC_BASE_PATH="" npm run dev   # mode démo local (mot de passe : demo1234), sans Supabase
./deploy.sh                                               # compile et copie dans ../docs/clients
```
