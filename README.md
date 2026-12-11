# Vistagram

Réseau social — projet SCRUM, IUT R&T Colmar.

## Branche moderation

- Signalements de publications, commentaires et utilisateurs.
- Interface `/moderation.html` avec filtres, pagination et décisions motivées.
- Masquage, suppression, bannissement et levée du bannissement.
- Journal persistant et révocation des sessions des comptes bannis.

**[Guide pas à pas VSCodium / Git / tests](docs/GUIDE-MODERATION.md)** · **[Contrat API](docs/API-MODERATION.md)**

### Installation et base de données

1. Installer les dépendances avec `npm ci`.
2. Créer le fichier `.env` à la racine en copiant `.env.example` et renseigner les variables d’environnement, notamment `JWT_SECRET`.
3. Lancer `npm run db:push`, puis `npm run dev`.

Prisma utilise désormais `env("DATABASE_URL")` dans son schéma. Le fichier `.env` doit donc être configuré avant `npm run db:push`, sinon l’initialisation de la base échoue. La valeur proposée dans `.env.example` est `DATABASE_URL="file:./dev.db"`.

### Tests et compilation

Lancer les tests avec `npm test`. Cette commande passe par `scripts/run-tests.mjs`, qui crée une base SQLite temporaire isolée et la supprime à la fin des tests, sans toucher à la base de développement. Le lancement direct de `npx vitest` est refusé.

Vérification TypeScript : `npx tsc --noEmit`. Compilation : `npm run build`.

### Accès à la modération

Créer un compte via l’inscription, puis lui attribuer localement le rôle administrateur avec `npm run user:role -- email@example.com ADMIN` (remplacer l’adresse par celle du compte inscrit). Se reconnecter ensuite avec ce compte pour accéder à `/moderation.html`.

Envoi de tes commits uniquement vers la branche prévue : `npm run push:moderation`.
