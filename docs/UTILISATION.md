# Utilisation et exploitation

Ce document explique comment faire tourner Vistagram au quotidien : le lancer, le configurer, gérer les comptes et la modération, sauvegarder les données et diagnostiquer un problème.

Il s'adresse à la personne qui installe et administre l'application. Les autres documents :

| Besoin | Document |
| ------ | -------- |
| Utiliser le site (publier, ajouter des amis, discuter…) | [GUIDE-UTILISATEUR.md](GUIDE-UTILISATEUR.md) |
| Première installation, pas à pas | [INSTALLATION.md](INSTALLATION.md) |
| Code, architecture, documentation générée | [DOC-TECHNIQUE.md](DOC-TECHNIQUE.md) |
| Routes de l'API de modération | [API-MODERATION.md](API-MODERATION.md) |
| Vérifier l'application avant une livraison | [PLAN-TESTS-MANUELS.md](PLAN-TESTS-MANUELS.md) |
| Risques et exigences de sécurité | [ANALYSE-RISQUES.md](ANALYSE-RISQUES.md) |

## 1. Lancer l'application

Trois façons de lancer Vistagram. Dans tous les cas, il faut d'abord un fichier `.env`, copié depuis `.env.example` (voir [section 2](#2-configuration)). `npm start` et Docker préparent la base eux-mêmes ; avec `npm run dev`, lancer une fois `npm run db:push` avant.

### En développement

```bash
npm run dev
```

Le serveur redémarre tout seul à chaque modification du code. Il écoute sur le port `PORT` de `.env` (3000 dans `.env.example`).

### En production, sans Docker

```bash
npm start
```

`npm start` compile d'abord le TypeScript dans `dist/`, crée ou met à jour la base, puis démarre le serveur. Après une mise à jour du code, il suffit de le relancer.

### Avec Docker

```bash
docker compose up --build
```

- Le site est sur le port **1337** : `docker-compose.yml` impose `PORT=1337` et `SITE_ORIGIN="http://localhost:1337"` au conteneur, quelle que soit la valeur de `.env`.
- Au démarrage, le conteneur lance `npm run db:push` : il crée la base si elle manque et met le schéma à jour en conservant les données.
- La base (`prisma/`) et les fichiers envoyés (`public/uploads/`) sont montés depuis le dossier du projet : ils sont conservés quand on reconstruit le conteneur.
- Arrêter : `Ctrl+C`, ou `docker compose down` si le conteneur tourne en arrière-plan.

### Les pages

Une fois le serveur lancé, sur `http://localhost:<PORT>` :

| Page | Adresse | Accès |
| ---- | ------- | ----- |
| Accueil (présentation) | `/` | Public |
| Inscription | `/register.html` | Public |
| Connexion, mot de passe oublié | `/login.html` | Public |
| Fil d'actualité | `/feed.html` | Connecté |
| Explorer | `/feed.html?view=explore` | Connecté |
| Publications d'un hashtag | `/feed.html?tag=<mot>` | Connecté |
| Une publication | `/feed.html?post=<id>` | Connecté |
| Créer une publication | `/create.html` | Connecté |
| Mon profil (modifier, déconnexion, suppression du compte) | `/dashboard.html` | Connecté |
| Profil d'un autre compte | `/profile.html?id=<id>` | Connecté |
| Amis (recherche, cercle, demandes envoyées) | `/friends.html` | Connecté |
| Notifications et demandes d'amis reçues | `/notifications.html` | Connecté |
| Messagerie | `/chat.html` | Connecté |
| Stories | `/stories.html` | Connecté — **aperçu seulement**, rien n'est publié ni enregistré |
| Modération | `/moderation.html` | `MODERATOR` et plus |

Ajouter `?demo=1` à une page sociale (par exemple `/feed.html?demo=1`) affiche une démonstration avec des données fictives, sans compte ni serveur de données.

## 2. Configuration

Tout se règle dans le fichier `.env` à la racine. Partir de `.env.example` :

```bash
cp .env.example .env
```

| Variable | Obligatoire | Rôle |
| -------- | ----------- | ---- |
| `DATABASE_URL` | Oui | Base SQLite. `file:./dev.db` place la base dans `prisma/dev.db` (le chemin est relatif au dossier `prisma/`). |
| `JWT_SECRET` | Oui | Clé qui signe les sessions. Mettre une longue valeur aléatoire. **Si elle est absente, le serveur utilise une clé de développement connue de tous** : ne jamais déployer sans. Changer cette clé déconnecte tout le monde. |
| `PORT` | Non | Port d'écoute. 1337 si absent ; 3000 dans `.env.example` ; 1337 avec Docker. |
| `SITE_ORIGIN` | Oui | Adresse du site vue par le navigateur, par exemple `http://localhost:3000`. C'est la seule origine autorisée pour la messagerie en temps réel, et la base des liens envoyés par e-mail. Elle doit correspondre exactement au port utilisé. |
| `RESEND_API_KEY` | Non | Clé du service d'e-mail [Resend](https://resend.com), pour le mot de passe oublié. |
| `PASSWORD_RESET_FROM` | Non | Adresse d'expéditeur des e-mails de réinitialisation, validée chez Resend. |
| `NODE_ENV` | Non | `production` active le cookie de session sécurisé (`Secure`). Le Dockerfile le met déjà. |

Une valeur générée au hasard pour `JWT_SECRET` :

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Après toute modification de `.env`, redémarrer le serveur.

### Mot de passe oublié

La fonction ne marche que si `RESEND_API_KEY`, `PASSWORD_RESET_FROM` et `SITE_ORIGIN` sont renseignés, et si `SITE_ORIGIN` est en `https://` (ou en `http://localhost`).

- **Sans cette configuration**, la page de connexion affiche « Le service est momentanément indisponible. Réessaie dans quelques instants. ». Le reste du site fonctionne normalement.
- **Avec**, l'utilisateur reçoit un lien valable **30 minutes**, utilisable une seule fois. Par sécurité, la réponse est la même que l'adresse existe ou non, et un compte banni ne reçoit pas de lien.

## 3. Comptes et rôles

### Donner un rôle

Le compte doit d'abord exister (créé depuis la page Inscription). Puis :

```bash
npm run user:role -- email@exemple.fr ADMIN
```

Le changement de rôle **déconnecte le compte concerné** sur tous ses appareils : il doit se reconnecter pour que le nouveau rôle s'applique.

### Ce que permet chaque rôle

| Action | `USER` | `MODERATOR` | `ADMIN` | `SUPER_ADMIN` |
| ------ | :----: | :---------: | :-----: | :-----------: |
| Utiliser le site, signaler un contenu ou un compte | ✅ | ✅ | ✅ | ✅ |
| Ouvrir `/moderation.html`, voir les signalements et le journal | | ✅ | ✅ | ✅ |
| Clore un signalement sans sanction, ou le rejeter | | ✅ | ✅ | ✅ |
| Masquer, réafficher ou supprimer une publication ; supprimer un commentaire | | | ✅ | ✅ |
| Onglet Utilisateurs : bannir et débannir | | | ✅ | ✅ |

Un compte ne peut agir que sur un rôle **inférieur** au sien : un `ADMIN` ne peut pas bannir un autre `ADMIN`. Pour une démonstration complète de la modération, donner le rôle **`ADMIN`**.

## 4. Modération au quotidien

1. Un utilisateur signale une publication (icône bouclier sur la publication) ou un compte (bouton « Signaler cet utilisateur » sur son profil). Il ne peut avoir qu'un signalement en attente par cible.
2. Sur `/moderation.html`, l'onglet **Signalements** liste les signalements, filtrables par statut (en attente, traité, rejeté) et par type (publication, commentaire, utilisateur). Chaque carte garde une copie du contenu au moment du signalement, même s'il a été modifié depuis.
3. « Examiner et décider » propose les décisions permises par le rôle. Un motif est demandé à chaque fois.
4. L'onglet **Utilisateurs** (`ADMIN`) permet de chercher un compte et de le bannir ou de lever le bannissement.
5. L'onglet **Journal des actions** garde une trace de chaque décision : qui, quand, sur quoi, et pourquoi.

**Effets d'un bannissement :** le compte ne peut plus se connecter (« Ce compte est banni. ») et ses actions sont refusées, même dans une session déjà ouverte. Ses publications et messages restent en place. Une publication **masquée** disparaît du fil pour tout le monde, y compris pour son auteur, jusqu'à ce qu'elle soit réaffichée.

> Limite connue : un compte banni qui avait déjà la messagerie ouverte peut encore y envoyer des messages jusqu'à ce qu'il recharge la page.

## 5. Données

### Où sont les données

| Données | Emplacement |
| ------- | ----------- |
| Comptes, publications, commentaires, j'aime, amis, messages, notifications, signalements, journal | Base SQLite `prisma/dev.db` (selon `DATABASE_URL`) |
| Photos et vidéos envoyées, photos de profil | `public/uploads/` |

Pour explorer ou corriger la base à la main :

```bash
npm run db:studio
```

### Sauvegarder

1. Arrêter le serveur, pour que la base ne soit pas en cours d'écriture.
2. Copier `prisma/dev.db` et le dossier `public/uploads/` au même moment : l'un sans l'autre donne des images manquantes ou des fichiers orphelins.

Pour restaurer, remettre ces deux éléments en place, puis relancer.

### Repartir d'une base vide

```bash
rm prisma/dev.db
npm run db:push
```

Les fichiers de `public/uploads/` peuvent aussi être supprimés : plus aucune publication n'y fait référence.

### Mettre à jour le schéma

Après une modification de `prisma/schema.prisma` (par exemple après un `git pull`) :

```bash
npx prisma generate
npm run db:push
```

`npm run db:push` conserve les données existantes : si une modification du schéma risque d'en perdre, il s'arrête et l'explique au lieu de l'appliquer.

### Suppression d'un compte par son propriétaire

Depuis « Mon profil », onglet « Mes informations », bouton « Supprimer mon compte ». C'est définitif : le compte, ses publications, ses commentaires, ses j'aime, ses amitiés, ses messages envoyés, ses signalements et ses notifications sont effacés. Il quitte ses conversations : celles où il ne reste plus personne sont supprimées, les autres continuent sans lui (un groupe reçoit un nouvel administrateur si besoin).

## 6. Règles et limites à connaître

| Sujet | Règle |
| ----- | ----- |
| Mot de passe | 6 caractères minimum |
| Pseudo | 3 caractères minimum, unique |
| Session | Reste ouverte 7 jours |
| Tentatives de connexion | 10 échecs par quart d'heure, ensuite « Trop de tentatives. Réessaie plus tard. ». L'inscription et le mot de passe oublié sont limités à 10 demandes par quart d'heure. |
| Médias | Images JPG, PNG, WebP, GIF, AVIF ; vidéos MP4, WebM, MOV, MKV ; 50 Mo maximum. Les photos sont recadrées, filtrées, tournées et éclaircies **sur le serveur**, et les photos de téléphone sont remises à l'endroit. |
| Visibilité | Une publication « Amis » n'est visible que par l'auteur et ses amis. |
| Hashtags | Un `#mot` dans le texte devient un lien. Le bloc « Tendances » montre les hashtags les plus utilisés sur 7 jours. |
| Notifications | Demande d'ami, nouveau message, j'aime et commentaire sur ses publications. Aucune notification pour ses propres actions. |
| Groupes de discussion | Il faut inviter au moins 2 amis. |
| Stories | Aperçu uniquement : aucune story n'est publiée ni enregistrée. |

## 7. Vérifier que tout fonctionne

```bash
npx tsc --noEmit
npm test
```

- `npx tsc --noEmit` vérifie les types, sans rien produire.
- `npm test` lance tous les tests, backend et frontend, sur une base temporaire. **Il ne touche jamais à `prisma/dev.db`.** Lancer `npx vitest` directement est refusé, précisément pour protéger la vraie base.
- Pour vérifier l'interface avant une livraison, suivre [PLAN-TESTS-MANUELS.md](PLAN-TESTS-MANUELS.md).
- Pour générer la documentation du code : voir [DOC-TECHNIQUE.md](DOC-TECHNIQUE.md).

## 8. Dépannage

| Symptôme | Cause probable | Solution |
| -------- | -------------- | -------- |
| `npm start` : « Définis DATABASE_URL » ou erreur Prisma au démarrage | Le fichier `.env` n'existe pas | `cp .env.example .env`, puis `npm start` |
| `docker compose up` : « env file .env not found » | Le fichier `.env` n'existe pas | `cp .env.example .env`, puis `docker compose up --build` |
| La messagerie ne se met pas à jour en direct | `SITE_ORIGIN` ne correspond pas à l'adresse ouverte dans le navigateur | Mettre exactement la même adresse et le même port, puis redémarrer |
| Connexion impossible en ouvrant le site par une adresse IP en `http://` (avec Docker ou `NODE_ENV=production`) | Le cookie de session est marqué `Secure` | Passer par `http://localhost:<port>` ou par une adresse en `https://` |
| Tout le monde est déconnecté après un redémarrage | `JWT_SECRET` a changé ou était absent | Fixer une valeur dans `.env` et ne plus la changer |
| Un compte vient de changer de rôle et n'a pas accès | Le changement de rôle ferme ses sessions | Se reconnecter |
| L'onglet Utilisateurs ou « Masquer la publication » n'apparaît pas | Le compte est `MODERATOR` | `npm run user:role -- <email> ADMIN`, puis se reconnecter |
| « Trop de tentatives. Réessaie plus tard. » | Limite de 10 essais par quart d'heure | Attendre 15 minutes |
| « Le service est momentanément indisponible » au mot de passe oublié | Resend n'est pas configuré | Renseigner `RESEND_API_KEY` et `PASSWORD_RESET_FROM` ([section 2](#mot-de-passe-oublié)) |
| Erreur Prisma au démarrage après un `git pull` | Le schéma a changé | `npx prisma generate`, puis `npm run db:push` |
| Une image publiée « n'est plus disponible » | Le fichier manque dans `public/uploads/` | Restaurer `public/uploads/` depuis la même sauvegarde que la base |
