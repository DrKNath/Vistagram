# Audit des entrées utilisateur affichées

Relecture statique des anciennes pages `chat.html`, `moderation.html` et `profile.html`, avec leurs scripts de rendu, sur la base de `main` au commit `df4cf70`. Les niveaux ci-dessous qualifient les points de durcissement observés. La relecture n’a identifié aucun chemin d’injection HTML confirmé pour les entrées examinées.

## Chat

- **Gabarits HTML dynamiques (priorité faible).** Les pseudos, titres et aperçus passent par `escapeHtml` avant insertion dans des nœuds texte construits avec `innerHTML`. Le corps des messages utilise directement `textContent`. Les gabarits insèrent aussi `unreadCount` dans le HTML et `friend.id` dans la valeur d’une case à cocher. Ces deux valeurs sont actuellement numériques côté serveur. Pour réduire cette dépendance au type des réponses API, construire ces éléments avec `createElement`, `textContent` et la propriété `value`. Voir [chat.html](../public/chat.html#L71), [aperçu des conversations](../public/chat.html#L144) et [cases à cocher du groupe](../public/chat.html#L201).
- **URL des médias (priorité faible).** Le rendu affecte `mediaUrl` à la propriété `src` d’un élément image ou vidéo. Le serveur valide le format du chemin à l’envoi. Le rendu peut aussi vérifier que l’URL résolue appartient à l’origine du site et cible un chemin de média attendu sous `/uploads/`, notamment pour les données déjà stockées. Voir [rendu des médias](../public/chat.html#L105) et [validation serveur](../src/modules/chat/chat.validation.ts#L21).

## Modération

Les pseudonymes, motifs de signalement et de sanction, notes de décision et aperçus conservés sont insérés comme texte via `el()`, qui utilise `textContent`. Cela s’applique aussi aux anciens aperçus que le script relit sous forme de texte brut. Les filtres passent par `URLSearchParams`. Aucun problème de rendu des entrées n’a été relevé dans ce périmètre. Voir [fonction de rendu](../public/assets/js/moderation.js#L10), [signalements](../public/assets/js/moderation.js#L48) et [journal](../public/assets/js/moderation.js#L79).

## Profil

- **Identifiant hors plage (priorité faible).** La page vérifie que le paramètre `id` contient des chiffres et représente une valeur positive. Elle accepte toutefois une valeur supérieure à la plage des entiers sûrs de JavaScript avant de lancer la requête. Vérifier également `Number.isSafeInteger(Number(id))` avant l’appel API, comme le fait déjà le formulaire de signalement. Voir [profile.html](../public/profile.html#L3) et [reporting.js](../public/assets/js/reporting.js#L18).
- Le pseudo et les erreurs sont affichés avec `textContent`. Le formulaire de signalement utilise un gabarit HTML statique et affiche ses données dynamiques comme texte. Aucun problème d’injection HTML n’a été relevé sur ces affichages.
