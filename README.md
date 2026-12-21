# Vistagram

Réseau social inspiré d'Instagram, réalisé en équipe en méthode SCRUM pour la SAE 5.02 (IUT R&T Colmar). On y partage photos, vidéos et textes avec ses amis, on discute en temps réel et une équipe de modération veille sur les contenus.

![Fil d'actualité](docs/images/feed.png)

| Créer une publication                            | Profil                               | Amis                             |
| ------------------------------------------------ | ------------------------------------ | -------------------------------- |
| ![Créer une publication](docs/images/create.png) | ![Profil](docs/images/dashboard.png) | ![Amis](docs/images/friends.png) |

## Fonctionnalités

État au 14 décembre 2026, branche `main`.

| Domaine             | Disponible                                                                                                                                                                                                        |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Comptes**         | Inscription, connexion, déconnexion ; session dans un cookie `httpOnly` ; limite de 10 tentatives par 15 minutes sur la connexion et l'inscription                                                                |
| **Profil**          | Page « Mon profil » : avatar, bio, nombre de publications et d'amis, grille des publications, modification du pseudo et de la bio ; page simple pour les autres membres (pseudo, date d'inscription, signalement) |
| **Publications**    | Texte, photo ou vidéo ; visibilité publique ou réservée aux amis ; modification et suppression par l'auteur                                                                                                       |
| **Médias**          | Envoi d'images et de vidéos (50 Mo max) ; images recompressées en JPEG ; formats carré, portrait et paysage, filtres Noir et blanc et Sépia, flou ; rotation et luminosité côté serveur                           |
| **Fil d'actualité** | Publications publiques et publications des amis, recherche dans le fil                                                                                                                                            |
| **Amis**            | Demandes, acceptation, refus, liste, blocage, suggestions par amis en commun                                                                                                                                      |
| **Messagerie**      | Conversations privées et de groupe en temps réel (Socket.io), accusés de lecture, envoi de photos et vidéos                                                                                                       |
| **Modération**      | Signalement d'une publication, d'un commentaire ou d'un membre ; back-office : masquage, suppression, bannissement, journal des actions                                                                           |
| **Hashtags**        | Côté serveur : publications d'un hashtag, tendances, recherche                                                                                                                                                    |

**En cours de développement :** likes et commentaires dans le fil, notifications, hashtags dans l'interface, retouche (rotation, luminosité) dans la page de création, photo de profil, mot de passe oublié, suppression du compte.

## Stack technique

Node.js 22 · TypeScript · Express 5 · Prisma + SQLite · Socket.io · Sharp · Vitest · HTML, CSS et JavaScript sans framework côté interface.

## Démarrage rapide

Le guide complet est dans [docs/INSTALLATION.md](docs/INSTALLATION.md).

```bash
npm ci
cp .env.example .env        # puis renseigner JWT_SECRET
npm run db:push
npm run dev                 # développement, rechargement automatique
```

L'application est disponible sur le port défini par `PORT` dans `.env` (3000 par défaut) : <http://localhost:3000/login.html>.

En production : `npm start`, qui compile le code et prépare la base avant de démarrer.

### Avec Docker

```bash
docker compose up --build
```

Le site est sur <http://localhost:1337> (le fichier `.env` doit exister, copié depuis `.env.example`). La base SQLite (`prisma/`) et les fichiers envoyés (`public/uploads/`) sont conservés entre deux démarrages.

### Variables d'environnement

| Variable       | Rôle                                                                                               |
| -------------- | -------------------------------------------------------------------------------------------------- |
| `DATABASE_URL` | Base SQLite, par exemple `file:./dev.db`                                                           |
| `JWT_SECRET`   | Clé de signature des sessions : une valeur longue et aléatoire, **obligatoire** hors développement |
| `PORT`         | Port du serveur                                                                                    |
| `SITE_ORIGIN`  | Adresse du site, seule origine autorisée pour Socket.io                                            |

### Compte administrateur

Créer un compte via l'inscription, puis lui donner le rôle administrateur :

```bash
npm run user:role -- email@exemple.fr ADMIN
```

Se reconnecter ensuite pour accéder à `/moderation.html`. Rôles possibles : `USER`, `MODERATOR`, `ADMIN`, `SUPER_ADMIN`.

## Commandes

| Commande                              | Effet                                                                             |
| ------------------------------------- | --------------------------------------------------------------------------------- |
| `npm run dev`                         | Serveur de développement avec rechargement                                        |
| `npm run build`                       | Compilation TypeScript vers `dist/`                                               |
| `npm start`                           | Compile, prépare la base, puis lance la version compilée                          |
| `npm test`                            | Tests Vitest sur une base SQLite temporaire isolée (`npx vitest` seul est refusé) |
| `npx tsc --noEmit`                    | Vérification des types                                                            |
| `npm run db:push`                     | Crée ou met à jour la base selon `prisma/schema.prisma`                           |
| `npm run db:studio`                   | Explorateur de la base (Prisma Studio)                                            |
| `npm run user:role -- <email> <rôle>` | Change le rôle d'un compte                                                        |

Après toute modification de `prisma/schema.prisma` : `npx prisma generate`, puis `npm run db:push`.

## Organisation du code

```text
server.ts                  Serveur HTTP + Socket.io
src/
  app.ts                   Application Express : routes et gestionnaire d'erreurs
  config/db.ts             Client Prisma
  middlewares/             Authentification (requireAuth) et rôles (requireRole)
  modules/                 Un dossier par domaine : routes, contrôleur, logique, validation, types
    auth/ users/ posts/ media/ friends/ chat/ comments/ moderation/ hashtags/
prisma/schema.prisma       Modèle de données
public/                    Interface : pages HTML, assets/css, assets/js
  assets/js/social.js      Socle commun des pages (affichage d'une publication, requêtes)
test/
  integration/             Tests des routes avec Supertest
  unit/                    Tests des règles métier
docs/                      Documentation
```

Règles du projet : la logique métier est écrite dans des fonctions pures, testables sans base ; toutes les réponses de l'API ont la forme `{ status: 'OK', ... }` ou `{ status: 'ERROR', errors: [...] }`.

## API

Toutes les routes, sauf l'inscription et la connexion, exigent une session.

| Préfixe                       | Domaine                                               |
| ----------------------------- | ----------------------------------------------------- |
| `/api/auth`                   | Inscription, connexion, déconnexion, session courante |
| `/api/users`                  | Profil, modification de son profil, recherche         |
| `/api/posts`                  | Fil, création, lecture, modification, suppression     |
| `/api/posts/:postId/comments` | Lire et ajouter des commentaires                      |
| `/api/media/uploads`          | Envoi d'une image ou d'une vidéo                      |
| `/api/friends`                | Amis, demandes, blocage, suggestions                  |
| `/api/chat`                   | Conversations, messages, groupes, lectures            |
| `/api/moderation`             | Signalements, décisions, bannissements, journal       |

Le détail de la modération est dans [docs/API-MODERATION.md](docs/API-MODERATION.md).

## Documentation

| Document                                                 | Contenu                                                                           |
| -------------------------------------------------------- | --------------------------------------------------------------------------------- |
| [docs/INSTALLATION.md](docs/INSTALLATION.md)             | Installation pas à pas                                                            |
| [docs/UTILISATION.md](docs/UTILISATION.md)               | Utilisation et exploitation : lancement, configuration, rôles, données, dépannage |
| [docs/GUIDE-UTILISATEUR.md](docs/GUIDE-UTILISATEUR.md)   | Guide de l'utilisateur du site                                                    |
| [docs/DOC-TECHNIQUE.md](docs/DOC-TECHNIQUE.md)           | Documentation technique générée avec TypeDoc                                      |
| [docs/PLAN-TESTS-MANUELS.md](docs/PLAN-TESTS-MANUELS.md) | Plan de tests manuels et résultats de la recette                                  |
| [docs/ANALYSE-RISQUES.md](docs/ANALYSE-RISQUES.md)       | Analyse des risques et exigences de sécurité                                      |
| [docs/AUDIT-ENTREES.md](docs/AUDIT-ENTREES.md)           | Audit de l'affichage des entrées utilisateur                                      |
| [docs/API-MODERATION.md](docs/API-MODERATION.md)         | Contrat de l'API de modération                                                    |
| [docs/GUIDE-MODERATION.md](docs/GUIDE-MODERATION.md)     | Guide pas à pas du module de modération                                           |
| [docs/VALIDATION.md](docs/VALIDATION.md)                 | Règles de validation                                                              |

## Méthode de travail

- Suivi des tâches sur Trello : À faire, En cours, Terminé.
- `main` est protégée : tout passe par une pull request relue par un membre de l'équipe.
- Une branche par tâche, créée depuis `main` à jour, supprimée après fusion.
- Avant une pull request : `npx tsc --noEmit` sans erreur et `npm test` vert.

## Équipe

| Membre                                  | Domaines                                                    |
| --------------------------------------- | ----------------------------------------------------------- |
| DrKNath/nath-frch (Nathanaël FRIEDRICH) | Chef de projet, documentation                               |
| SachaDias (Sacha Dias-Pierot)           | Messagerie, infrastructure, notifications, comptes          |
| Anas Assmy                              | Modération, sécurité, comptes                               |
| Ensi Celikovic (Eclkv)                  | Réseau social, publications, architecture, qualité et tests |
| Noé Coeffic (MOOONSTREEE)               | Réseau social, design, médias et retouche                   |
| Adame Bouhssine (adame-683)             | Interactions sociales, notifications, documentation         |
| Yasin Karakus (Yasinktr06)              | Design de l'interface, hashtags et tendances                |
