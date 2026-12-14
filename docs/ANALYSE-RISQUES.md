# Analyse des risques et exigences de sécurité

Analyse réalisée le 14 décembre 2026 sur `main` (commit `e03a361`), par relecture du code, exécution des tests (231 tests verts) et `npm audit`. Elle complète [AUDIT-ENTREES.md](AUDIT-ENTREES.md), qui détaille l'affichage des entrées utilisateur.

**En résumé :** le socle est solide (mots de passe hachés, contrôle d'accès sur chaque route, requêtes Prisma, affichage sans injection HTML, limite de tentatives de connexion). Les trois risques à traiter en priorité sont **les dépendances vulnérables**, **la clé de session par défaut** si `JWT_SECRET` est absent, et **le CORS trop ouvert de l'API REST**.

## 1. Ce qu'il faut protéger

| Bien                                               | Pourquoi                                                                            |
| -------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Comptes et sessions                                | Usurper un compte permet de publier, d'écrire et de modérer à la place de quelqu'un |
| Mots de passe                                      | Souvent réutilisés ailleurs par les utilisateurs                                    |
| Publications réservées aux amis et messages privés | Données personnelles, confidentialité promise par la visibilité « Amis »            |
| Rôles de modération                                | Un modérateur peut masquer, supprimer et bannir                                     |
| Fichiers envoyés (`public/uploads/`)               | Servis à tous les visiteurs                                                         |
| Base SQLite (`prisma/dev.db`)                      | Contient toutes les données ; un seul fichier                                       |
| Disponibilité du service                           | Démonstration et rendu du projet                                                    |

## 2. Exigences de sécurité

| #   | Exigence                                                            | État                                                                                                    | Où                                                                 |
| --- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| E1  | Mots de passe stockés hachés et salés                               | ✅ bcrypt, coût 10                                                                                      | `src/modules/auth/auth.ts`                                         |
| E2  | Session non lisible en JavaScript, non envoyée depuis un autre site | ✅ cookie `httpOnly`, `sameSite: lax`, `secure` en production, 7 jours                                  | `src/modules/auth/auth.controller.ts`                              |
| E3  | Session révocable (bannissement, changement de rôle)                | ✅ `authVersion` vérifié à chaque requête                                                               | `src/middlewares/auth.middleware.ts`                               |
| E4  | Limiter les essais de mot de passe                                  | ✅ 10 essais / 15 min sur connexion et inscription                                                      | `src/modules/auth/auth.routes.ts`                                  |
| E5  | Authentification exigée sur toutes les routes privées               | ✅ `requireAuth`                                                                                        | modules `src/modules/*`                                            |
| E6  | Droits vérifiés côté serveur (auteur, membre, rôle)                 | ✅ auteur pour modifier et supprimer, membre pour le chat, `requireRole` pour la modération             | services et routes                                                 |
| E7  | Visibilité « Amis » respectée partout                               | ✅ fil, publication, hashtags                                                                           | `posts.service.ts`, `hashtags.ts`                                  |
| E8  | Blocage et bannissement effectifs                                   | 🟡 REST et nouvelles connexions au chat bloqués ; un banni déjà connecté au chat peut encore écrire     | `chat.socket.ts`, `chat.ts`                                        |
| E9  | Aucune injection SQL                                                | ✅ accès à la base uniquement via Prisma                                                                | `src/config/db.ts`                                                 |
| E10 | Aucune injection HTML ou script dans les pages                      | ✅ affichage par `textContent`, URL de média filtrées (`safeMedia`), `mediaUrl` du chat validé          | `public/assets/js/social.js`, [AUDIT-ENTREES.md](AUDIT-ENTREES.md) |
| E11 | Entrées validées côté serveur                                       | ✅ fichiers `*.validation.ts` de chaque module                                                          | `src/modules/*`                                                    |
| E12 | Fichiers envoyés contrôlés                                          | 🟡 type et taille (50 Mo) contrôlés, images recompressées ; vidéos enregistrées telles quelles          | `src/modules/media/`                                               |
| E13 | Origines autorisées limitées                                        | 🟡 Socket.io limité à `SITE_ORIGIN` ; API REST ouverte à toutes les origines (`cors({ origin: true })`) | `server.ts`, `src/app.ts`                                          |
| E14 | Secrets hors du code                                                | 🟡 `.env` ignoré par Git, mais clé par défaut `dev-secret-change-me` si `JWT_SECRET` manque             | `src/modules/auth/auth.ts`                                         |
| E15 | Dépendances sans vulnérabilité connue                               | ❌ `npm audit` : 12 vulnérabilités (1 critique, 8 hautes, 3 modérées)                                   | `package-lock.json`                                                |
| E16 | Actions de modération tracées                                       | ✅ journal `ModerationLog`, sans suppression possible par l'API                                         | module `moderation`                                                |
| E17 | En-têtes de sécurité HTTP                                           | ❌ aucun (pas de `Content-Security-Policy`, `X-Frame-Options`, etc.)                                    | `src/app.ts`                                                       |
| E18 | Droit à l'effacement des données                                    | ❌ suppression du compte en cours de développement                                                      | module `users`                                                     |

## 3. Risques

Niveau = impact × probabilité, sur l'application telle qu'elle serait mise en ligne.

| #   | Risque                                                                                                                 | Impact | Probabilité | Niveau                    | Mesures en place                                                         | Action proposée                                                                                           |
| --- | ---------------------------------------------------------------------------------------------------------------------- | ------ | ----------- | ------------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| R1  | Dépendance vulnérable exploitée (`npm audit` : proxy-addr critique ; multer, sharp, engine.io, ws, body-parser hautes) | Élevé  | Moyenne     | **Élevé**                 | aucune                                                                   | `npm audit fix`, mettre à jour `multer`, `sharp` et `socket.io`, relancer `npm test`                      |
| R2  | Sessions falsifiables si l'application démarre sans `JWT_SECRET` (clé par défaut connue)                               | Élevé  | Moyenne     | **Élevé**                 | `.env.example` rappelle la variable                                      | Refuser de démarrer sans `JWT_SECRET` hors développement                                                  |
| R3  | Requêtes envoyées depuis un autre site avec la session de l'utilisateur (CORS REST ouvert)                             | Élevé  | Faible      | **Moyen**                 | cookie `sameSite: lax` qui bloque l'envoi du cookie depuis un autre site | Limiter `cors()` de `src/app.ts` à `SITE_ORIGIN`, comme pour Socket.io                                    |
| R4  | Mot de passe deviné                                                                                                    | Élevé  | Faible      | **Moyen**                 | bcrypt, limite de 10 essais / 15 min                                     | Exiger 8 caractères minimum (6 aujourd'hui)                                                               |
| R5  | Membre banni qui continue d'écrire dans le chat                                                                        | Moyen  | Faible      | **Moyen**                 | nouvelles connexions refusées                                            | Vérifier `isBanned` dans `sendMessage` et couper ses sockets au bannissement (déjà dans Trello)           |
| R6  | Saturation du disque par des envois de 50 Mo                                                                           | Moyen  | Faible      | **Moyen**                 | limite de 50 Mo par fichier, connexion obligatoire                       | Quota par compte ou limite d'envois par heure                                                             |
| R7  | Clic piégé (page Vistagram affichée dans une `iframe` d'un autre site) ou script tiers                                 | Moyen  | Faible      | **Faible**                | affichage sans injection                                                 | Ajouter `helmet` (en-têtes de sécurité, `Content-Security-Policy`)                                        |
| R8  | Vidéo malformée servie aux autres membres                                                                              | Faible | Faible      | **Faible**                | type MIME contrôlé, extension imposée, fichier servi comme vidéo         | Vérifier la signature du fichier (premiers octets)                                                        |
| R9  | Perte de toutes les données (un seul fichier SQLite)                                                                   | Élevé  | Faible      | **Moyen**                 | volume Docker persistant                                                 | Sauvegarde régulière de `prisma/dev.db`                                                                   |
| R10 | Données conservées après départ d'un membre (RGPD)                                                                     | Moyen  | Moyenne     | **Moyen**                 | suppression en cascade prévue dans le schéma pour la plupart des tables  | Terminer la suppression du compte ; relier `Notification.userId` à `User` avec `onDelete: Cascade`        |
| R11 | Régression de sécurité introduite par une modification                                                                 | Moyen  | Moyenne     | **Moyen**                 | 231 tests, `main` protégée, relecture des PR                             | Lancer `npm test` avant chaque fusion ; remettre une CI                                                   |
| R12 | Lien de réinitialisation de mot de passe détournable (fonction à venir)                                                | Élevé  | Moyenne     | **Élevé** à la conception | —                                                                        | Jeton aléatoire à usage unique, expiration courte, stocké haché, même réponse que l'adresse existe ou non |

## 4. Plan d'action

À faire avant le rendu, du plus important au moins important :

1. **R1** : `npm audit fix` puis mise à jour des dépendances directes signalées ; tests verts.
2. **R2** : arrêt du serveur au démarrage si `JWT_SECRET` est absent en production.
3. **R3** : `cors()` limité à `SITE_ORIGIN` dans `src/app.ts`.
4. **R12** : appliquer les règles ci-dessus lors du développement du mot de passe oublié.
5. **R4, R7** : mot de passe de 8 caractères minimum, ajout de `helmet`.

Reporté après le rendu : R5, R6, R8, R9, R10 (hors suppression du compte, déjà en cours).
