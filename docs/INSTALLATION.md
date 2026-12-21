# Installation

Ces étapes permettent de lancer Vistagram en local. Il faut Node.js 22.

## 1. Installer les dépendances

```bash
npm install
```

## 2. Configurer les variables d'environnement

Copier `.env.example` en `.env` à la racine du projet :

```bash
cp .env.example .env
```

Sous Windows (invite de commandes) : `copy .env.example .env`.

Les valeurs d'exemple suffisent pour un essai en local. Avant une mise en ligne, remplacer `JWT_SECRET` par une longue valeur aléatoire.

## 3. Lancer l'application

```bash
npm start
```

`npm start` compile d'abord le TypeScript, crée la base SQLite si elle n'existe pas et met son schéma à jour, puis démarre le serveur. Il n'y a rien d'autre à lancer.

L'application est alors disponible sur le port défini par `PORT` dans `.env` (3000 par défaut) : <http://localhost:3000/login.html>.

Pour développer, `npm run dev` relance le serveur à chaque modification du code (après avoir lancé une fois `npm run db:push`).

## Avec Docker

```bash
cp .env.example .env
docker compose up --build
```

L'application est disponible sur <http://localhost:1337/login.html>. La base (`prisma/`) et les fichiers envoyés (`public/uploads/`) sont conservés entre deux démarrages.
