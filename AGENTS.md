# Consignes de développement — projet

- Lire l'architecture existante et la demande avant de modifier le code ; ne pas supposer une stack.
- Ne pas écraser de travail local : inspecter `git status` et les différences avant toute modification importante.
- Proposer un plan court avant une tâche complexe ou risquée ; privilégier des étapes vérifiables.
- Réutiliser les modules existants et limiter le périmètre des modifications ; ne pas ajouter de dépendance sans justification.
- Traiter les données, secrets, permissions et commandes destructives avec prudence ; demander accord pour les opérations externes ou irréversibles.
- Écrire ou adapter des tests proportionnés au changement ; exécuter les vérifications disponibles, puis distinguer tests réussis, échoués et non exécutés.
- Ne jamais déclarer « terminé » sans preuve ni inventer un résultat, une configuration ou un test.
- Pour les procédures détaillées, préférer les Skills : `/initialiser-projet`, `/audit-projet`, `/debug-racine`, `/verification-finale`, `/reprise-mission`.
- N'utiliser des sous-agents que pour les tâches réellement séparables ; privilégier `subagent_explore` pour la lecture et éviter plusieurs agents écrivant les mêmes fichiers.
- Ne pas pousser, fusionner, déployer ou publier sans demande explicite.

## Social Media Studio Vintalyze

- Aucune publication réelle sans autorisation explicite dans la session courante ; privilégier les brouillons et les appels API dry-run/mocks pendant les tests.
- Les tokens et clés API ne doivent jamais être commités, journalisés ou renvoyés au client ; utiliser les champs chiffrés Postiz et les variables d'environnement.
- Les connecteurs externes doivent rester isolés par provider ; ne pas mélanger la logique Zernio ou Buffer au code générique de publication.
- Les médias destinés à Zernio/Buffer doivent être servis par une URL HTTPS publique stable ; une URL localhost n'est pas publiable.

## Environnement média public local Vintalyze

- Le studio se lance avec `scripts/start-social-studio.ps1` et s'arrête avec `scripts/stop-social-studio.ps1` ; ces scripts gèrent aussi le serveur média public local sur le port `3210`.
- `scripts/serve-public-uploads.js` sert uniquement des fichiers médias sous `UPLOAD_DIRECTORY`, sans listing de dossier, et est exposé en HTTPS par Tailscale Funnel à l'adresse configurée dans `PUBLIC_UPLOADS_URL`.
- Le stockage reste `STORAGE_PROVIDER="local"` ; `PUBLIC_UPLOADS_URL` ne change que la base des nouvelles URLs médias générées par le stockage local. Les anciens médias déjà enregistrés avec `http://localhost:4200` ne deviennent pas publics automatiquement.
- Tailscale Funnel est configuré en arrière-plan vers `http://127.0.0.1:3210`. Sur ce poste, `tailscale set --accept-dns=false` est utilisé pour que le nom public Funnel soit résolu via les ingress publics Tailscale et passe les protections SSRF internes.
- En mode `NOT_SECURED=true`, les uploads Uppy locaux doivent reproduire les en-têtes `auth`, `showorg` et `impersonate` lus depuis les cookies navigateur et ne pas utiliser `withCredentials` ; le backend local n'active pas `Access-Control-Allow-Credentials` dans ce mode.
