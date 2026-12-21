# Image Node 22 (Debian "slim", pas alpine : évite les soucis connus du
# moteur Prisma et de Sharp avec la libc musl d'alpine).
FROM node:22-slim

WORKDIR /app

# L'image "slim" n'embarque pas OpenSSL, dont le moteur de Prisma a besoin :
# sans lui, "prisma db push" échoue au démarrage ("Schema engine error").
RUN apt-get update -y \
    && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*

# Dépendances d'abord, pour profiter du cache Docker tant que package*.json
# ne change pas.
COPY package.json package-lock.json ./
RUN npm ci

# Puis le reste du code.
COPY . .

# Génère le client Prisma pour la plateforme de l'image (jamais celui du
# poste de dev, qui correspond à un autre OS/architecture), et compile le
# TypeScript vers dist/.
RUN npx prisma generate
RUN npm run build

ENV NODE_ENV=production
EXPOSE 1337

# npm run db:push est sans danger à rejouer à chaque démarrage : il crée
# prisma/dev.db seulement s'il manque (scripts/prepare-db.mjs), synchronise
# le schéma, puis met à niveau les anciens signalements si besoin
# (scripts/backfill-reports.ts) — aucune de ces étapes ne supprime de
# données existantes.
CMD ["sh", "-c", "npm run db:push && node dist/server.js"]
