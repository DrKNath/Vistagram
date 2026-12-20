# Plan de tests manuels

Ce plan vérifie dans le navigateur les parcours que les tests automatiques (`npm test`) ne voient pas : l'affichage, les boutons, les messages et le temps réel. Il se joue avant chaque livraison, sur une base neuve.

Pour chaque étape, noter dans **Résultat obtenu** : ✅ si c'est conforme, ❌ suivi d'une courte description sinon, ⏭ si l'étape n'a pas pu être jouée.

| Date | Testeur | Commit testé (`git log -1 --oneline`) | Navigateur |
| ---- | ------- | ------------------------------------- | ---------- |
| 20/12/2026 | Recette **automatisée** (script Playwright), pas jouée à la main | `ea48145 Merge pull request #40 from DrKNath/fix/apercu-fidele` | Chromium (Playwright), 1280×900 |

> **Mode de passage.** Cette recette a été jouée automatiquement par un script Playwright qui suit le plan étape par étape dans un vrai navigateur (Chromium), avec un contexte de navigation séparé par compte, sur une base neuve. Chaque résultat a été vérifié dans la page (textes affichés, boutons, images publiées), et non seulement par l'API. Aucune erreur JavaScript relevée pendant le passage. Elle ne remplace pas un passage humain pour le rendu visuel (mise en page, lisibilité).

## Préparation

1. Partir d'une base vide : `npm ci`, `cp .env.example .env` (renseigner `JWT_SECRET`), `npm run db:push`, puis `npm run dev`. L'application est sur <http://localhost:3000/login.html>.
2. Utiliser un navigateur ou une fenêtre privée par compte : deux onglets d'un même navigateur partagent la même session.
3. Les sections s'enchaînent dans l'ordre : les comptes créés à l'inscription servent ensuite partout.

Comptes utilisés (mot de passe `motdepasse123` pour tous) :

| Compte | Email              | Rôle dans les tests                                     |
| ------ | ------------------ | ------------------------------------------------------- |
| alice  | `alice@test.local` | Autrice des publications                                |
| bob    | `bob@test.local`   | Devient ami d'alice                                     |
| chloe  | `chloe@test.local` | Sans lien avec alice ; signale, puis est bannie         |
| modo   | `modo@test.local`  | Passé `MODERATOR` avec `npm run user:role` (section 7)  |

Pour ouvrir le profil d'un autre compte, il faut son identifiant : il est visible dans `npm run db:studio`, table `User`.

## 1. Inscription et connexion

| Étape | Résultat attendu | Résultat obtenu |
| ----- | ---------------- | --------------- |
| **1.1** Ouvrir `register.html` et créer le compte alice (email, pseudo `alice`, mot de passe et confirmation identiques). | Redirection vers le fil (`feed.html`), connecté en tant qu'alice. | ✅ |
| **1.2** Se déconnecter, puis recréer un compte avec l'email `alice@test.local` et un autre pseudo. | Message « Un compte existe déjà avec cet email ou ce nom d'utilisateur. », pas de redirection. | ✅ |
| **1.3** Recommencer avec un nouvel email mais le pseudo `alice`. | Même message, aucun compte créé. | ✅ |
| **1.4** Saisir l'email `alice@test` (sans point après le @). | Message « Email invalide. » renvoyé par le serveur. | ✅ |
| **1.5** Saisir un pseudo de 2 caractères, puis un mot de passe de 5 caractères. | Le navigateur bloque l'envoi et demande au moins 3 caractères pour le pseudo, 6 pour le mot de passe. | ✅ |
| **1.6** Saisir une confirmation différente du mot de passe. | Message « Les mots de passe ne correspondent pas. », formulaire non envoyé. | ✅ |
| **1.7** Créer les comptes bob, chloe et modo. | Chaque inscription mène au fil. | ✅ |
| **1.8** Se déconnecter, puis ouvrir directement `feed.html`. | Renvoi vers la page de connexion. | ✅ |
| **1.9** Sur `login.html`, se connecter en alice avec un mauvais mot de passe. | Message « Adresse e-mail ou mot de passe incorrect. » | ✅ |
| **1.10** Se connecter en alice avec le bon mot de passe. | Arrivée sur le fil, connecté en tant qu'alice. | ✅ |

## 2. Publication

| Étape | Résultat attendu | Résultat obtenu |
| ----- | ---------------- | --------------- |
| **2.1** (alice) Ouvrir `create.html` et cliquer sur Publier sans rien écrire, puis avec seulement des espaces. | Sans texte, le navigateur bloque l'envoi (champ obligatoire) ; avec des espaces, message « Ajoute quelques mots à ta publication. » Rien n'est publié. | ✅ |
| **2.2** Écrire « Premier test public », visibilité Public, publier. | Retour au fil ; la publication est en tête avec l'étiquette « Public ». | ✅ |
| **2.3** Choisir une photo JPG, appliquer le filtre Noir et blanc et le format Carré · 1:1, écrire un texte, publier. | La photo apparaît dans le fil, carrée et en noir et blanc. | ✅ |
| **2.4** Choisir un fichier non pris en charge (par exemple un `.txt` ou un `.pdf`). | Message « Choisis une image JPG, PNG, WebP, GIF ou AVIF, ou une vidéo MP4, WebM, MOV ou MKV. » | ✅ |
| **2.5** Publier une courte vidéo MP4 avec un texte. | La vidéo est lisible dans le fil. | ✅ |
| **2.6** Publier « Réservé aux amis » avec la visibilité Amis. | La publication apparaît chez alice avec l'étiquette « Amis ». | ✅ |
| **2.7** (chloe) Ouvrir le fil. | chloe voit « Premier test public » mais pas « Réservé aux amis ». | ✅ |
| **2.8** (alice) Publier un texte de test, puis cliquer sur sa corbeille. | Boîte « Supprimer ce moment ? » ; après confirmation, la publication disparaît du fil. | ✅ |

## 3. Modification d'une publication

| Étape | Résultat attendu | Résultat obtenu |
| ----- | ---------------- | --------------- |
| **3.1** (alice) Sur « Premier test public », cliquer sur le crayon à côté de la corbeille. | Boîte « Modifier ce moment » avec le texte actuel déjà rempli. | ✅ |
| **3.2** Remplacer le texte par « Premier test public (modifié) » et cliquer sur Enregistrer. | La boîte se ferme, le texte change dans la carte sans recharger, message « Ta publication a été modifiée. » | ✅ |
| **3.3** Recharger la page. | Le texte modifié est conservé, l'étiquette « Public » n'a pas changé. | ✅ |
| **3.4** Modifier le texte de la publication avec photo (2.3). | Le texte change, la photo est conservée. | ✅ |
| **3.5** Ouvrir le crayon, effacer tout le texte, cliquer sur Enregistrer. | La boîte reste ouverte avec le message « Le contenu du post est requis. » | ✅ |
| **3.6** Cliquer sur Annuler. | La boîte se ferme, le texte n'a pas changé. | ✅ |
| **3.7** (chloe) Regarder « Premier test public (modifié) » dans le fil. | Ni crayon ni corbeille : seulement l'icône bouclier (Signaler). | ✅ |

## 4. Signalement

Sur le fil, la boîte de signalement s'affiche pour l'instant sans mise en forme (ses styles sont dans `moderation.css`) : le noter, mais ce n'est pas bloquant.

| Étape | Résultat attendu | Résultat obtenu |
| ----- | ---------------- | --------------- |
| **4.1** (chloe) Cliquer sur le bouclier de « Premier test public (modifié) ». | Boîte « Signaler » avec « Publication #… » (numéro de la publication). | ✅ |
| **4.2** Écrire un motif de 2 caractères et envoyer. | Le navigateur bloque l'envoi (3 caractères minimum). | ✅ |
| **4.3** Écrire « Test de signalement » et cliquer sur Envoyer le signalement. | Message « Signalement envoyé. L’équipe de modération pourra l’examiner. » | ✅ |
| **4.4** Signaler une deuxième fois la même publication. | Message « Tu as déjà un signalement en attente pour cette cible. » | ✅ |
| **4.5** Ouvrir `profile.html?id=<id d'alice>`, cliquer sur Signaler cet utilisateur, envoyer un motif. | Boîte « Signaler » avec « Utilisateur » ; message de succès comme en 4.3. | ✅ |
| **4.6** (alice) Ouvrir `profile.html?id=<son propre id>`. | Le bouton Signaler cet utilisateur n'est pas affiché. | ✅ |

## 5. Amis

| Étape | Résultat attendu | Résultat obtenu |
| ----- | ---------------- | --------------- |
| **5.1** (alice) Ouvrir `friends.html`, chercher « b ». | Le navigateur bloque la recherche (2 caractères minimum). | ✅ |
| **5.2** Chercher « bo ». | bob apparaît avec un bouton Ajouter. | ✅ |
| **5.3** Cliquer sur Ajouter. | Message « Demande envoyée, en attente. » ; bob est listé dans « En attendant leur réponse ». | ✅ |
| **5.4** (bob) Ouvrir `friends.html`. | La demande d'alice apparaît (« T’a envoyé une demande. ») avec Accepter et Refuser. | ❌ Écart avec le plan, pas un bug : la demande n'est pas sur `friends.html` mais sur `notifications.html` (bloc « Demandes d’amis », « Souhaite rejoindre ton cercle. »), avec Accepter et Refuser. |
| **5.5** (bob) Cliquer sur Accepter. | alice passe dans « Ton cercle » de bob. | ✅ (accepté depuis `notifications.html`) |
| **5.6** (alice) Recharger `friends.html`. | bob est dans « Ton cercle » d'alice. | ✅ |
| **5.7** (bob) Ouvrir le fil. | bob voit maintenant « Réservé aux amis » d'alice. | ✅ |
| **5.8** (alice) Envoyer une demande à chloe ; (chloe) cliquer sur Refuser. | La demande disparaît des deux côtés ; alice et chloe ne sont pas amies. | ✅ (refusé depuis `notifications.html`) |
| **5.9** (alice) Renvoyer une demande à chloe, puis cliquer sur Annuler la demande. | La demande disparaît chez alice et chez chloe. | ✅ |
| **5.10** (alice) Sur bob, cliquer sur Retirer de mes amis et confirmer. | Boîte « Retirer cet ami ? » ; après confirmation, bob n'est plus dans « Ton cercle ». | ✅ |
| **5.11** Renvoyer une demande à bob et la faire accepter (nécessaire pour la section 6). | alice et bob sont de nouveau amis. | ✅ |

Le blocage et les suggestions d'amis n'ont pas encore de bouton dans l'interface : ils sont couverts par les tests automatiques (`test/integration/friends.test.ts`).

## 6. Messagerie (chat)

| Étape | Résultat attendu | Résultat obtenu |
| ----- | ---------------- | --------------- |
| **6.1** (alice) Ouvrir `chat.html`. | « Démarrer avec un ami » propose bob, pas chloe. | ✅ |
| **6.2** Cliquer sur « Discuter avec bob ». | La conversation avec bob s'ouvre. | ✅ |
| **6.3** (bob) Ouvrir `chat.html` dans son navigateur et laisser la page ouverte. (alice) Envoyer « Salut bob ». | Le message apparaît chez alice, et chez bob sans recharger la page. | ✅ |
| **6.4** (bob) Ouvrir la conversation avec alice. | Chez alice, le message indique « Lu par : bob ». | ✅ |
| **6.5** (alice) Cliquer sur Envoyer sans texte ni fichier. | Message « Écrivez un message ou joignez un fichier. », rien n'est envoyé. | ✅ |
| **6.6** (alice) Joindre une photo et envoyer. | « Envoi du média en cours... » puis la photo s'affiche dans la conversation, des deux côtés. | ✅ |
| **6.7** (alice) Dans « Créer un groupe », saisir un nom, cocher bob, cliquer sur Créer le groupe. | Le groupe apparaît dans « Conversations », marqué Groupe, avec « Membres : » alice et bob. | ❌ Groupe non créé : « participantIds doit contenir au moins 2 identifiants ». Il faut inviter au moins 2 amis et alice n'en a qu'un (bob) à ce stade. Problème du plan, pas de l'application (création de groupe couverte par `test/integration/chat.test.ts`). |
| **6.8** (chloe) Ouvrir `chat.html`. | Message « Vous n'avez pas encore d'amis. Ajoutez-en depuis la page dédiée. » et « Ajoutez des amis pour pouvoir créer un groupe. » : chloe ne peut écrire à personne. | ✅ |

## 7. Modération

Avant de commencer, passer modo en modérateur, puis le reconnecter :

```bash
npm run user:role -- modo@test.local MODERATOR
```

| Étape | Résultat attendu | Résultat obtenu |
| ----- | ---------------- | --------------- |
| **7.1** (chloe, simple utilisateur) Ouvrir `moderation.html`. | Message « Cet espace est réservé à l’équipe de modération. », aucune donnée affichée. | ✅ |
| **7.2** (modo) Se reconnecter, puis ouvrir `moderation.html`. | Onglet Signalements avec les deux signalements de chloe (publication et utilisateur) : auteur, motif, date, aperçu. | ✅ |
| **7.3** Filtrer par statut, puis par type de cible. | La liste se met à jour selon le filtre. | ✅ |
| **7.4** Sur le signalement de la publication : Examiner et décider, choisir « Masquer la publication », écrire un motif, Confirmer la décision. | Message « Décision enregistrée dans le journal. » ; le signalement passe dans les traités. | ❌ En MODERATOR, seuls « Clore sans sanction » et « Rejeter le signalement » sont proposés : masquer, réafficher et bannir sont réservés à ADMIN. Rejoué avec modo passé ADMIN : « Décision enregistrée dans le journal. » |
| **7.5** (alice et chloe) Recharger le fil. | La publication masquée n'apparaît plus. | ✅ |
| **7.6** (modo) Retrouver le signalement dans les traités, cliquer sur « Réafficher la publication ». | La publication revient dans le fil. | ✅ (modo en ADMIN, voir 7.4) |
| **7.7** (modo) Onglet Utilisateurs : chercher chloe, choisir « Bannir le compte » avec un motif. | La décision est enregistrée. | ✅ (modo en ADMIN, voir 7.4) |
| **7.8** (chloe) Dans sa session déjà ouverte, recharger le fil ; puis se déconnecter et se reconnecter. | Les actions sont refusées ; la connexion affiche « Ce compte est banni. » | ✅ (session ouverte : publier → refusé 403 ; connexion : « Ce compte est banni. ») |
| **7.9** (modo) Choisir « Lever le bannissement » pour chloe. | La décision est enregistrée. | ✅ |
| **7.10** (chloe) Se connecter. | Connexion acceptée. | ✅ |
| **7.11** (modo) Onglet Journal des actions. | Chaque décision (masquage, réaffichage, bannissement, levée) apparaît avec son auteur, sa date, sa cible et son motif. | ✅ |

## 8. J'aime et commentaires

| Étape | Résultat attendu | Résultat obtenu |
| ----- | ---------------- | --------------- |
| **8.1** (bob) Sur « Premier test public » d'alice, cliquer sur J'aime. | Le cœur se remplit, le compteur passe à 1. | ✅ |
| **8.2** Recharger la page. | La publication est toujours aimée, compteur à 1. | ✅ |
| **8.3** Cliquer de nouveau sur le cœur. | « Je n'aime plus », le compteur revient à 0. | ✅ |
| **8.4** Ouvrir Commentaires, écrire « Bravo » et valider. | Le commentaire s'affiche avec le pseudo de bob, « Commentaires · 1 ». | ✅ |
| **8.5** (alice) Ouvrir les commentaires de cette publication. | Le commentaire de bob est visible ; alice ne peut pas le supprimer. | ✅ |
| **8.6** (bob) Supprimer son commentaire. | Le commentaire disparaît, le compteur revient à 0. | ✅ |

## 9. Hashtags et tendances

| Étape | Résultat attendu | Résultat obtenu |
| ----- | ---------------- | --------------- |
| **9.1** (alice) Publier « Sortie au #lac », visibilité Public. | Dans le fil, `#lac` est un lien. | ✅ |
| **9.2** Cliquer sur `#lac`. | Le fil n'affiche que les publications avec #lac ; titre « #lac » et lien « Voir tout le fil ». | ✅ |
| **9.3** Regarder la colonne de droite. | Le bloc « Tendances » contient #lac avec son nombre de publications. | ✅ |
| **9.4** Cliquer sur « Voir tout le fil ». | Toutes les publications reviennent. | ✅ |
| **9.5** Ouvrir `feed.html?tag=inconnu`. | Message « Aucune publication visible ne porte ce hashtag. » | ✅ |

## 10. Notifications

| Étape | Résultat attendu | Résultat obtenu |
| ----- | ---------------- | --------------- |
| **10.1** (chloe) Envoyer une demande d'ami à alice. (alice) Ouvrir `notifications.html`. | Une notification de demande d'ami de chloe, non lue. | ✅ |
| **10.2** (bob) Aimer et commenter une publication d'alice. (alice) Actualiser les notifications. | « bob a aimé ta publication. » et « bob a commenté ta publication. » | ✅ |
| **10.3** (alice) Aimer et commenter sa propre publication. | Aucune nouvelle notification pour alice. | ✅ |
| **10.4** (bob) Envoyer un message à alice dans le chat. | alice reçoit une notification de nouveau message. | ✅ |
| **10.5** (alice) Cliquer sur « Marquer comme lue » sur une notification, puis recharger. | Le compteur de non lues diminue de 1 et la notification reste « Lue » après rechargement. | ✅ |
| **10.6** Cliquer sur la notification « bob a aimé ta publication. » | La publication concernée s'ouvre. | ✅ |

## 11. Profil et retouche

| Étape | Résultat attendu | Résultat obtenu |
| ----- | ---------------- | --------------- |
| **11.1** (alice) Ouvrir son profil (`dashboard.html`), modifier le profil et choisir une photo de profil. | La nouvelle photo s'affiche sur le profil et dans le menu. | ✅ |
| **11.2** Ouvrir `create.html`, choisir une photo, tourner de 90°, monter la luminosité, publier. | L'image publiée est tournée et éclaircie comme dans l'aperçu. | ✅ |
| **11.3** Publier une photo prise **en portrait avec un téléphone**. | Elle s'affiche debout dans le fil, pas couchée. | ✅ (photo simulée : JPEG paysage marqué « portrait » par l'EXIF, comme un téléphone → publiée debout, 400×600 ; pas de vrai téléphone) |

## 12. Mot de passe oublié

| Étape | Résultat attendu | Résultat obtenu |
| ----- | ---------------- | --------------- |
| **12.1** Sur `login.html`, cliquer sur « Mot de passe oublié ? » et saisir `alice@test.local`. | Sans clé Resend dans `.env` : message « Réinitialisation momentanément indisponible. » Avec une clé : un e-mail de réinitialisation arrive. Préciser le cas testé. | ❌ Cas testé : sans clé Resend. Comportement correct (service signalé indisponible), mais le texte affiché est « Le service est momentanément indisponible. Réessaie dans quelques instants. » et non celui du plan. Écart de libellé. |

## 13. Suppression du compte

| Étape | Résultat attendu | Résultat obtenu |
| ----- | ---------------- | --------------- |
| **13.1** Créer un compte `temp@test.local`, publier « À supprimer ». | La publication apparaît dans le fil. | ✅ |
| **13.2** (temp) Profil → « Supprimer mon compte » → « Supprimer définitivement ». | Retour à la page de connexion. | ✅ |
| **13.3** Se reconnecter avec temp. | Connexion refusée. | ✅ |
| **13.4** (alice) Recharger le fil. | « À supprimer » n'apparaît plus. | ✅ |

## Bilan

| Section | Étapes | ✅ | ❌ | ⏭ |
| ------- | ------ | -- | -- | -- |
| 1. Inscription et connexion | 10 | 10 | 0 | 0 |
| 2. Publication | 8 | 8 | 0 | 0 |
| 3. Modification | 7 | 7 | 0 | 0 |
| 4. Signalement | 6 | 6 | 0 | 0 |
| 5. Amis | 11 | 10 | 1 | 0 |
| 6. Messagerie | 8 | 7 | 1 | 0 |
| 7. Modération | 11 | 10 | 1 | 0 |
| 8. J'aime et commentaires | 6 | 6 | 0 | 0 |
| 9. Hashtags et tendances | 5 | 5 | 0 | 0 |
| 10. Notifications | 6 | 6 | 0 | 0 |
| 11. Profil et retouche | 3 | 3 | 0 | 0 |
| 12. Mot de passe oublié | 1 | 0 | 1 | 0 |
| 13. Suppression du compte | 4 | 4 | 0 | 0 |
| **Total** | **86** | **82** | **4** | **0** |

Anomalies relevées (numéro de l'étape, ce qui s'est passé, capture si possible) :

Aucun bug de l'application n'a été relevé. Les 4 ❌ sont des écarts entre le plan et l'application ; c'est le plan qu'il faut corriger :

- **5.4** : les demandes d'amis reçues sont affichées sur `notifications.html`, pas sur `friends.html`. Corriger l'étape (et 5.5, 5.8) pour pointer vers `notifications.html`.
- **6.7** : la création d'un groupe demande au moins 2 amis invités. Avec les comptes du plan, alice n'a que bob. Ajouter une étape où modo devient ami d'alice avant 6.7, ou cocher bob et modo.
- **7.4** (et 7.6, 7.7, 7.9) : masquer, réafficher une publication et bannir sont réservés au rôle ADMIN. Remplacer `MODERATOR` par `ADMIN` dans la commande de la section 7.
- **12.1** : le message affiché sans clé Resend est « Le service est momentanément indisponible. Réessaie dans quelques instants. ». Mettre ce texte dans « Résultat attendu ».
