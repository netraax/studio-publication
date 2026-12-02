---
name: social-media-studio
description: Piloter le Social Media Studio Vintalyze sans publication réelle non validée.
---

# Social Media Studio

1. Utiliser l'API publique Postiz (`POST /public/v1/posts`, `/public/v1/upload`, `/public/v1/media-from-url`, `/public/v1/integrations`) ou le MCP Postiz s'il est configuré.
2. Pendant les tests, créer uniquement des brouillons (`type: "draft"`) ou des publications planifiées clairement marquées TEST ; ne jamais utiliser `type: "now"` sans autorisation explicite de l'utilisateur dans la session courante.
3. Importer les vidéos du studio vidéo via `uploadFromUrl` ou la bibliothèque Media, puis attacher leur id au post.
4. Pour chaque plateforme, adapter texte, titre et hashtags ; respecter les settings du provider. TikTok exige un média vidéo/photo.
5. Présenter une prévisualisation textuelle et la liste exacte des comptes, dates et médias ; attendre la validation utilisateur avant de transformer un brouillon en publication planifiée ou immédiate. Pour `zernio-tiktok` et `buffer-tiktok`, ne renseigner `content_preview_confirmed: true` et `express_consent_given: true` qu'après une validation explicite de l'utilisateur dans la session courante.
6. Les connecteurs `zernio-tiktok`, `buffer-tiktok`, `buffer-instagram` et `buffer-youtube` exigent une URL média publique HTTPS stable. Ne jamais présenter une URL locale comme publiable. Buffer et Zernio n'acceptent que `content_posting_method: "DIRECT_POST"` pour TikTok ; utiliser le connecteur TikTok natif pour un brouillon Creator Inbox. Buffer ne transmet pas les réglages TikTok de confidentialité, interactions, musique, lieu ou contenu commercial. Pour `buffer-instagram`, utiliser uniquement post/reel/carrousel/story, collaborateurs, trial reel, label IA et `first_comment` ; ne pas promettre musique Instagram native, localisation, stickers ni commentaires threadés séparés. Pour `buffer-youtube` : exactement une vidéo MP4/MOV, titre obligatoire, le texte devient la description ; tags et miniature personnalisée non transmis par Buffer.
7. Après création ou modification, rapporter l'id du post, son état, la date et les erreurs éventuelles ; ne jamais inventer de statistiques.
8. Pour les recommandations, utiliser uniquement les analytics réellement récupérées ; indiquer explicitement si aucune donnée n'est disponible.
