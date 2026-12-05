# APLACADOS CLIENTS

Application web (PWA) de gestion de la relation client pour APLACADOS : clients, notes personnelles,
historique des contacts et relances. Conçue pour l'iPhone (Safari, « Sur l'écran d'accueil »), utilisable aussi sur tablette et ordinateur.

- **Interface** : Next.js (export statique) + Tailwind CSS, style « verre » inspiré d'iOS, français.
- **Données** : Supabase (PostgreSQL + temps réel), **sans mot de passe**.
- **Hébergement** : GitHub Pages, dossier `docs` → https://fbonacci1618-tech.github.io/everything/

## Mise en place de la base (une seule fois)

1. Créer un projet sur https://supabase.com (offre gratuite).
2. **SQL Editor** › nouvelle requête › coller le contenu de `supabase/schema.sql` › **Run**.
3. **Project Settings › API** : copier *Project URL* et la clé *anon public*.
4. Ouvrir l'app et les coller dans l'écran « Connexion à la base ». Elles restent uniquement sur l'appareil.

⚠️ Sans mot de passe, toute personne qui possède l'adresse **et** la clé peut lire et modifier les clients :
ne les partagez pas et ne les mettez jamais dans ce dépôt public.
Ne jamais utiliser la clé *service_role* ni le mot de passe de la base dans l'application.

## Développement

```bash
npm install
NEXT_PUBLIC_DEMO=1 NEXT_PUBLIC_BASE_PATH="" npm run dev   # mode démo local, sans Supabase
./deploy.sh                                               # compile et publie dans ../docs
```
