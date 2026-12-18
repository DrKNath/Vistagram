# Documentation technique (TypeDoc)

La documentation technique du serveur est **générée** à partir des commentaires JSDoc du code TypeScript (`src/`), avec [TypeDoc](https://typedoc.org/).

## Générer la documentation

Depuis la racine du projet :

```bash
npx typedoc@0.28 --options docs/typedoc.json
```

- Aucune dépendance n'est ajoutée au projet : `npx` télécharge TypeDoc le temps de la commande.
- Le résultat est un site HTML dans `docs/technique/` : ouvrir `docs/technique/index.html` dans un navigateur.
- `docs/technique/` est un dossier **généré** : le régénérer après chaque modification plutôt que de le modifier à la main, et ne pas le committer (à ajouter au `.gitignore`, à valider avec drkilleur).

## Configuration

`docs/typedoc.json` :

| Option | Valeur | Rôle |
| --- | --- | --- |
| `entryPoints` / `entryPointStrategy` | `../src`, `expand` | Documente chaque fichier de `src/` (un module par fichier). |
| `exclude` | `**/*.test.ts` | Les tests ne sont pas documentés. |
| `skipErrorChecking` | `true` | Génère même si le client Prisma n'est pas généré sur la machine. |
| `excludePrivate` | `true` | Seule l'API exportée apparaît. |
| `lang` | `fr` | Interface de la documentation en français. |

## Écrire des commentaires utiles

TypeDoc reprend les blocs `/** ... */` placés juste au-dessus d'une fonction, d'une classe ou d'un type exporté. Le style du projet (voir `src/modules/notifications/notifications.ts`) :

```ts
/**
 * Marque une notification comme lue.
 *
 * @param userId Destinataire de la notification.
 * @param notificationId Notification concernée.
 * @return La notification mise à jour.
 * @throws {NotificationsError} 404 si elle n'existe pas ou n'appartient pas à `userId`.
 */
```

- Première phrase : ce que fait la fonction (elle sert de résumé dans les listes).
- `@param`, `@return`, `@throws` pour les fonctions exportées des modules.
- Pour les fonctions pures (règles métier), préciser « Fonction pure : » en tête.

## Contenu généré

Un module par fichier de `src/`, notamment :

- `modules/*/*.ts` : logique métier (fonctions pures et accès Prisma) ;
- `modules/*/*.controller.ts` : contrôleurs Express (une fonction par route, avec la route en commentaire) ;
- `modules/*/*.types.ts` : types échangés avec le front ;
- `sockets/` : temps réel (Socket.io).
