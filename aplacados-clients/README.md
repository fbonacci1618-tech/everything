# APLACADOS CLIENTS

Application web (PWA) de gestion de la relation client pour APLACADOS : clients, notes personnelles,
historique des contacts et relances. Conçue pour l'iPhone (Safari, « Sur l'écran d'accueil »).

- **Interface** : Next.js (export statique) + Tailwind CSS, style « verre » inspiré d'iOS, français.
- **Données** : enregistrées uniquement sur l'appareil (IndexedDB), sans compte ni mot de passe, fonctionne hors ligne.
- **Sauvegarde** : Réglages › « Sauvegarder maintenant » crée un fichier `.json` (à garder dans Fichiers/iCloud, WhatsApp ou e-mail).
  Un rappel s'affiche si la dernière sauvegarde date de plus de 7 jours. « Restaurer une sauvegarde » relit ce fichier
  (ou une sauvegarde de l'ancienne app Aplacados).
- **Reprise** : au premier lancement, les clients de l'ancienne app présents sur l'iPhone sont repris automatiquement.
- **Hébergement** : GitHub Pages, dossier `docs` → https://fbonacci1618-tech.github.io/everything/

## Développement

```bash
npm install
NEXT_PUBLIC_BASE_PATH="" npm run dev   # local
./deploy.sh                            # compile et publie dans ../docs
```
