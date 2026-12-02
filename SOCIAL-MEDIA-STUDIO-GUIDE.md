# Guide d’utilisation — Vintalyze Social Media Studio

## 1. Démarrage et arrêt simples

Depuis Windows, double-cliquez sur les raccourcis du bureau :

- `Studio Publication` pour démarrer Docker (PostgreSQL/Redis/Temporal), backend, orchestrateur et frontend, puis ouvrir le dashboard ;
- `Arreter Studio Publication` pour arrêter les trois processus applicatifs Postiz lancés par le script.

Ces raccourcis utilisent `wscript.exe` et des scripts PowerShell cachés : aucune fenêtre PowerShell ou terminal ne reste ouverte. Le raccourci de démarrage attend que le backend et le frontend répondent, puis crée un ticket local aléatoire valide 60 secondes et utilisable une seule fois pour ouvrir directement le dashboard authentifié. Ce ticket ne contient ni mot de passe ni clé API ; s'il expire ou a déjà été utilisé, Postiz retombe sur la page de connexion. Les commandes `START-SOCIAL-STUDIO.cmd` et `STOP-SOCIAL-STUDIO.cmd` restent disponibles pour un usage manuel, mais elles peuvent afficher une console.

URLs :

- Dashboard : http://localhost:4200/social-studio
- Backend API : http://localhost:3100
- Orchestrateur : http://localhost:3002/health/status

Les journaux sont dans `.studio-run\logs`. L'infrastructure Docker reste volontairement active à l'arrêt pour éviter des redémarrages lents ; pour l'arrêter aussi :

```bash
docker compose -f docker-compose.dev.yaml stop postiz-postgres postiz-redis temporal
```

Le script ne touche pas au port 3000, qui appartient à un autre projet de cette machine. Le backend Postiz utilise le port 3100.

## 2. Compte local et ouverture automatique

Le compte local utilisé est celui de l’organisation Vintalyze qui possède les intégrations connectées. Le raccourci **Studio Publication** ouvre automatiquement cette session sur ce PC grâce au ticket local décrit ci-dessus ; vous n’avez pas besoin de saisir ou transmettre le mot de passe.

Si vous utilisez un autre poste, un autre navigateur après expiration de session, ou si le ticket automatique échoue, connectez-vous manuellement depuis la page Postiz. Ne communiquez jamais le mot de passe ou les clés API dans un chat.

## 3. Connexion de TikTok avec Buffer — connecteur recommandé

1. Créez ou ouvrez votre compte Buffer.
2. Vérifiez l’adresse e-mail du compte Buffer ; l’API l’exige.
3. Dans Buffer, connectez votre compte TikTok comme channel.
4. Ouvrez https://publish.buffer.com/settings/api.
5. Dans l’onglet Personal Access, créez une clé API.
6. Récupérez l’identifiant de l’organisation avec cette requête GraphQL :

```graphql
query GetOrganizations {
  account {
    organizations {
      id
      name
    }
  }
}
```

7. Récupérez l’identifiant du channel TikTok :

```graphql
query GetChannels {
  channels(input: { organizationId: "VOTRE_ORGANIZATION_ID" }) {
    id
    name
    displayName
    service
  }
}
```

Copiez l’`id` dont `service` vaut `tiktok`.

8. Dans le Social Studio, cliquez sur **TikTok via Buffer**.
9. Collez :
   - la clé API Buffer ;
   - l’identifiant du channel TikTok.
10. Cliquez sur Connect.
11. Lors de la composition, relisez la prévisualisation exacte puis cochez les deux confirmations utilisateur. Elles sont obligatoires : elles évitent qu’un appel API ou un agent publie en attestant une validation qui n’a pas eu lieu.

Le connecteur Buffer accepte uniquement la publication directe (`DIRECT_POST`). Il ne peut pas créer de brouillon TikTok Creator Inbox et ne transmet pas les réglages de confidentialité, interactions, musique, lieu ou contenu commercial ; le composer les masque et le connecteur les refuse au lieu de les ignorer silencieusement. Pour un brouillon Creator Inbox, utilisez le connecteur TikTok natif.

Limites à revérifier avant usage réel : l’offre Buffer Free indique actuellement une clé API, jusqu’à 3 channels et 10 posts programmés par channel. Les conditions peuvent changer ; vérifiez la page Buffer avant de baser un usage dessus.

## 4. Connexion de TikTok avec Zernio — alternative

1. Créez un compte Zernio et connectez votre compte TikTok dans Zernio.
2. Créez une clé API Zernio.
3. Récupérez l’identifiant du compte avec `GET /v1/accounts?platform=tiktok` ; utilisez le champ `accounts[]._id`.
4. Dans le Social Studio, cliquez sur **TikTok via Zernio**.
5. Collez la clé API et l’identifiant du compte.
6. Lors de la composition, relisez la prévisualisation exacte puis cochez les deux confirmations utilisateur.

Comme Buffer, ce connecteur accepte uniquement `DIRECT_POST` dans Postiz. Zernio supporte techniquement les brouillons Creator Inbox, mais Postiz ne pourrait pas représenter correctement leur état tant qu’ils ne sont pas publiés ; utilisez le connecteur TikTok natif pour ce mode.

La gratuité de Zernio doit être revérifiée au moment de la connexion. La documentation indique que les conditions d’écriture API peuvent dépendre du billing.

## 5. Instagram, Facebook et YouTube

Ces connecteurs utilisent les intégrations OAuth natives de Postiz. Ils nécessitent des applications développeur et des variables d’environnement complémentaires avant de pouvoir être testés réellement.

### Instagram

1. Convertissez le compte Instagram en compte professionnel ou créateur.
2. Créez une application Meta.
3. Configurez Instagram Login ou Facebook Login selon le mode choisi.
4. Ajoutez les permissions de publication de contenu Instagram.
5. Renseignez `INSTAGRAM_APP_ID` et `INSTAGRAM_APP_SECRET` dans `.env` sans les committer. Pour le mode Facebook Business, Postiz utilise aussi les variables Facebook.
6. Redémarrez le backend puis cliquez sur Instagram dans le Social Studio.

### Facebook Pages

1. Créez une application Meta.
2. Associez votre Page Facebook.
3. Demandez les permissions nécessaires à la publication et lecture d’engagement, notamment `pages_manage_posts`, `pages_read_engagement` et `pages_show_list`.
4. Configurez `FACEBOOK_APP_ID` et `FACEBOOK_APP_SECRET` dans `.env`.
5. Connectez la Page depuis le Social Studio.

### YouTube

1. Créez un projet Google Cloud.
2. Activez YouTube Data API v3.
3. Configurez l’écran de consentement OAuth.
4. Créez un client OAuth Web avec l’URL de callback Postiz.
5. Ajoutez `YOUTUBE_CLIENT_ID` et `YOUTUBE_CLIENT_SECRET` dans `.env`.
6. Connectez YouTube depuis le Social Studio.

Le quota standard YouTube permet environ 100 uploads/jour, mais Google peut appliquer ses propres contrôles et limitations.

## 6. Vidéos locales, import et URLs publiques temporaires

### Importer un dossier Windows dans la médiathèque

Les vidéos restent stockées localement dans `uploads/` par le stockage local Postiz. Aucun S3 ni service cloud de stockage n'est utilisé.

```bash
node scripts/import-local-media.js "C:\cheminers\mes-videos"
# optionnel : node scripts/import-local-media.js "C:\chemin" --recursive
```

Vous pouvez aussi définir `LOCAL_VIDEO_DIR` dans `.env.local` (fichier ignoré par Git). Le script utilise la clé déjà présente dans la configuration MCP locale, ou `POSTIZ_API_KEY` / `POSTIZ_API_KEY_FILE`. Il n'affiche jamais la clé.

Limite native du stockage local Postiz : les MP4 sont le format vidéo le plus sûr. Si un MOV/WebM/AVI est refusé par l'API native, convertissez-le d'abord en MP4 dans votre studio vidéo.

### Exposer temporairement une seule vidéo en HTTPS

Buffer et Zernio ne peuvent pas télécharger une vidéo servie en `localhost`. Pour exposer uniquement une vidéo choisie, sans ouvrir vos dossiers Windows :

```bash
node scripts/share-media.js "C:\cheminersideo.mp4"
```

Le script :

- copie le fichier dans `.media-share/<identifiant-aléatoire>/` ;
- sert uniquement cette copie sur une route non devinable ;
- désactive le listing de dossier ;
- ouvre un Cloudflare Quick Tunnel gratuit sans compte ;
- supprime la copie temporaire à l'arrêt avec Ctrl+C.

Laissez la fenêtre ouverte jusqu'à ce que Buffer/Zernio ait récupéré la vidéo. Pour une publication programmée, le média doit encore être accessible au moment où le worker lance réellement la publication. Un Quick Tunnel est donc adapté aux tests et publications proches, pas à une programmation longue si le PC ou le tunnel s'arrête.

Test réel effectué : URL publique Cloudflare `HTTP 200`, `Content-Type: video/mp4`, racine du tunnel `HTTP 404`. Le DNS local Windows a mis un peu de temps à résoudre le sous-domaine, mais la résolution publique `1.1.1.1` et le téléchargement HTTPS ont fonctionné.

## 7. Pilotage par Devin, API et MCP

Le backend expose le MCP Postiz sur `http://localhost:3100/mcp`; une requête non authentifiée retourne bien `401`, ce qui confirme que la route existe et exige un identifiant.

La configuration locale a été générée dans `.devin/mcp_config.local.json`, fichier ignoré par Git, avec la clé de l’organisation locale. La valeur n’a pas été affichée ni commitée. Le test réel `initialize` + `tools/list` a réussi : 24 outils Postiz sont disponibles, dont intégrations, posts, médias et analytics.

Si vous recréez la base locale, régénérez cette configuration avec :

```bash
node scripts/configure-local-mcp.js
node scripts/test-local-mcp.js
```

Pour l’API HTTP publique de cette version, envoyez la clé brute dans l’en-tête `Authorization`, sans préfixe `Bearer` : `Authorization: VOTRE_CLE`. Les tokens OAuth `pos_` sont eux transmis directement de la même façon.

Pendant les tests, Devin doit créer uniquement des brouillons ou des publications clairement marquées TEST. Aucune publication immédiate réelle ne doit être lancée sans validation explicite dans la session courante. Pour Buffer/Zernio, les champs `content_preview_confirmed` et `express_consent_given` ne doivent être vrais qu’après validation explicite de la prévisualisation exacte.

Les identifiants saisis dans les champs personnalisés et les cookies fournis par l’extension ne transitent plus encodés dans l’URL du navigateur : ils sont temporairement conservés en `sessionStorage` puis envoyés dans le corps de la requête de connexion et stockés chiffrés par Postiz. Si ce stockage est bloqué, la connexion est refusée au lieu de retomber sur une URL contenant le secret.

## 8. Licence AGPL-3.0

Postiz est distribué sous AGPL-3.0. Un usage strictement local et interne ne déclenche pas les mêmes obligations qu’une mise à disposition publique. En revanche, si Vintalyze propose une version modifiée de Postiz en service réseau à des utilisateurs, l’AGPL peut exiger de proposer le code source correspondant, modifications incluses, sous la même licence.

Avant toute mise en production ou commercialisation, faites valider le modèle retenu : service séparé, fork publié, ou réécriture indépendante.

## 9. État de validation actuel

Réellement vérifié en local :

- PostgreSQL, Redis et Temporal démarrés.
- Schéma Prisma synchronisé.
- Backend disponible sur `http://localhost:3100`.
- Orchestrator disponible sur `http://localhost:3002/health/status`.
- Frontend disponible sur `http://localhost:4200`.
- Compilation production frontend réussie, y compris TypeScript.
- Calendrier Postiz ouvert en navigateur avec un compte local.
- Écran `Social Studio` ouvert en navigateur.
- Connecteurs Instagram, Facebook, YouTube, TikTok natif, TikTok Business, Zernio et Buffer visibles.
- Modal Buffer affichant les champs `Buffer personal API key` et `Buffer TikTok channel id`.
- Tests mockés des connecteurs passés avec `pnpm run test:social-connectors`, y compris cohérence des files Temporal (`buffer`/`zernio`), rejet des URLs localhost/IP privées/IPv6 internes, validations de consentement, rejet du mode UPLOAD non représentable, revalidation Buffer au moment de la publication, cycle Zernio `pending → completed`, erreurs sans identifiant de post et vérification de l’endpoint analytics Zernio
- Les providers `buffer-tiktok` et `zernio-tiktok` sont associés au composer/prévisualisation TikTok du calendrier.
- API publique locale authentifiée : `GET /public/v1/is-connected` retourne 200 avec la clé locale.
- Test de bout en bout local sans réseau social : création d’un canal Buffer fictif clairement marqué TEST, puis création d’un vrai brouillon `DRAFT` via `POST /public/v1/posts` (id `cmx54przm0000tplcglwxeoyb`). Ce test n’a contacté ni Buffer ni TikTok.

Non encore testé réellement :

- connexion d’un compte social réel ;
- création d’un brouillon avec un vrai média ;
- publication programmée de bout en bout ;
- analytics réels ;
- comportement réel des statuts asynchrones Zernio contre un vrai compte (le cycle `pending → published/failed` est implémenté et testé en mock, mais pas encore observé sur l’API réelle) ;
- aucune statistique réelle tant qu’aucun compte social réel n’est connecté ;
- agent Copilot intégré, dont l’endpoint `/copilot/chat/info` retourne actuellement 404 dans cette version locale.

Aucune publication publique réelle n’a été effectuée.
