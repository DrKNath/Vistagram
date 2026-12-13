# Installation

Ces étapes permettent de lancer Vistagram en local.

## 1. Installer les dépendances

```bash
npm ci
```

## 2. Configurer les variables d'environnement

Copier `.env.example` en `.env` à la racine du projet, puis renseigner les valeurs (en particulier `JWT_SECRET`) :

```bash
cp .env.example .env
```

## 3. Initialiser la base de données

```bash
npm run db:push
```

Cette commande applique le schéma Prisma à la base SQLite définie par `DATABASE_URL` dans `.env`.

## 4. Lancer l'application

```bash
npm run build
npm start
```

`npm start` exécute la version compilée (`dist/server.js`), d'où l'étape `npm run build` au préalable. L'application est alors disponible sur le port défini par `PORT` dans `.env`.
