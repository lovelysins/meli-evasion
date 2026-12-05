# Livre d'or des 50 ans de Sandrine : installation (≈ 15 min)

Le site est dans `docs/` (hébergé par GitHub Pages). Les photos des invités sont enregistrées dans le dépôt, dans `docs/souvenirs/`. Comme une page GitHub Pages ne peut pas recevoir de fichier toute seule, un petit **relais gratuit** (`relais/worker.js`, Cloudflare Workers) reçoit la photo et la commit dans le dépôt. Les invités n'ont besoin d'aucun compte.

Code de la soirée (contenu dans le lien du QR code) : **9990d4**

## 1. Créer un jeton GitHub limité à ce dépôt
GitHub → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate.
- Repository access : *Only select repositories* → `meli-evasion`
- Permissions : *Contents* = **Read and write** (rien d'autre)
- Durée : jusqu'à la fin de la semaine suffit.
Copiez le jeton. Ne le collez que dans Cloudflare (étape 2), jamais dans un message ni dans un fichier.

## 2. Créer le relais sur Cloudflare (gratuit)
dash.cloudflare.com → Workers & Pages → Create → **Create Worker** → nommez-le `souvenirs-sandrine` → Deploy → *Edit code* → remplacez tout par le contenu de `relais/worker.js` → Deploy.
Puis Settings → Variables and Secrets :

| Nom | Type | Valeur |
|---|---|---|
| `GITHUB_TOKEN` | Secret | le jeton de l'étape 1 |
| `REPO` | Texte | `lovelysins/meli-evasion` |
| `BRANCH` | Texte | `claude/eloquent-curie-s2yp6i` |
| `PARTY_CODE` | Texte | `9990d4` |
| `ALLOWED_ORIGIN` | Texte | `https://lovelysins.github.io` |

Copiez l'adresse du worker (`https://souvenirs-sandrine.XXXX.workers.dev`).

## 3. Brancher le site au relais
Dans `docs/config.js`, mettez cette adresse dans `WORKER: "..."` (sans `/` final), puis commit sur la branche `claude/eloquent-curie-s2yp6i`.

## 4. Activer GitHub Pages
Dépôt → Settings → Pages → *Deploy from a branch* → branche `claude/eloquent-curie-s2yp6i`, dossier **/docs** → Save.
Le site sera à : **https://lovelysins.github.io/meli-evasion/** (1 à 2 minutes). Le QR code doit pointer vers `https://lovelysins.github.io/meli-evasion/?k=9990d4`.

## 5. Tester
1. Ouvrez `https://lovelysins.github.io/meli-evasion/?k=9990d4` sur un téléphone en navigation privée.
2. Déposez une photo + un mot : le message « Merci ! » apparaît et le souvenir s'affiche tout de suite.
3. Sur un autre appareil, rechargez : le souvenir doit y être (comptez jusqu'à 30 s).
4. Ouvrez le lien **sans** `?k=...` et essayez de poster : le site doit refuser.
5. Supprimez votre test (voir ci-dessous).

## Modérer / supprimer
Dépôt → `docs/souvenirs/` : supprimez le fichier `.jpg` et retirez l'entrée correspondante dans `index.json`.

## À savoir
- Le dépôt est public : les photos déposées sont lisibles par quiconque trouve le dépôt. Passez le dépôt en privé après la soirée (le site s'arrêtera alors d'afficher les photos) ou retirez les fichiers.
- Le code `9990d4` dans le QR code évite les dépôts au hasard sur Internet, mais toute personne qui a le QR code peut poster. Pour couper les dépôts : supprimez le jeton ou le worker.
- Photos et textes seulement (pas de vidéo).
