# Le Lunatic — compteur de dates

Webapp mobile (PWA) pour compter les dates d'une partie du **Lunatic**, de 4 à 7 joueurs.
Un seul marqueur tient le téléphone, en portrait. Interface en français, sans compte ni serveur.

- Toujours deux troupes, une colonne chacune : Rouges et Bleus. À 5 et 7 joueurs, on indique au
  lancement laquelle compte un joueur de plus.
- Saisie par **swipe vertical** (vers le haut : ajouter, vers le bas : retirer) ou par les boutons **+** / **−**.
- **Clôture** affichée en permanence : dates qui manquent à la troupe la plus proche de la victoire.
- Saisons, Saison décisive à 1-1, victoire à 2 Saisons.
- Extension **Événements**, facultative : une carte révélée à chaque Tour de Régisseur.
- « Annuler » sur tout l'historique de la partie ; sauvegarde automatique ; utilisable hors ligne.

| Joueurs | Troupes | Cible | Saison décisive |
|---|---|---|---|
| 4 | 2 contre 2 | 21 | 31 |
| 5 | 3 contre 2 | 27 pour la troupe de 3, 21 pour l'autre | 39 et 31 |
| 6 | 3 contre 3 | 21 | 31 |
| 7 | 4 contre 3 | 25 pour la troupe de 4, 21 pour l'autre | 37 et 31 |

### Extension Événements

- **Soirée animée** : 30 événements et 15 cartes neutres. **Soirée tranquille** : 15 événements tirés
  au hasard et 15 cartes neutres.
- « Nouveau Tour » révèle la carte suivante. Elle reste affichée pendant tout le Tour ; un appui
  l'agrandit. Quand la pioche est vide, la défausse est remélangée.
- « Tomates bien mûres », « Soirée télévisée » et « Soirée mime » ajoutent un bouton par troupe pour
  appliquer la perte ou le bonus. Un score ne descend pas sous 0 et un bonus peut faire gagner la Saison.
- « Annuler » remet la carte sur la pioche : le même événement ressortira.
- Les textes sont dans `src/game/events.ts`, avec les numéros du document de l'extension.

## Prérequis

Node.js 20 ou plus récent (testé avec Node 24) et npm.

```sh
npm install
```

## Lancer en développement

```sh
npm run dev
```

Ouvre l'adresse « Local » affichée (http://localhost:5173). En développement, le service worker
n'est pas actif : le mode hors ligne ne se teste qu'avec le build (voir plus bas).

## Tests

```sh
npm test                 # tests unitaires (Vitest) : règles, historique, sauvegarde, calcul du swipe
```

Vérification de l'interface dans Chromium (tactile simulé et souris, 360 × 640 et 390 × 844,
paysage, événements, hors ligne), avec captures d'écran :

```sh
npm run build
npx vite preview --port 4173          # dans un premier terminal
node scripts/ui-check.mjs captures    # dans un second ; captures dans ./captures
```

Le script utilise le Chromium installé (`/usr/bin/chromium` par défaut ; sinon passer le chemin
en 3e argument ou via `CHROMIUM_PATH`). `playwright-core` ne télécharge aucun navigateur.

## Build

```sh
npm run build      # vérification des types puis site statique dans dist/
npm run preview    # sert dist/ sur http://localhost:4173 (et sur le réseau local)
```

Tous les chemins sont relatifs (`base: './'`) : `dist/` fonctionne tel quel dans n'importe quel
sous-dossier. Polices (Lilita One, Lexend) et icônes sont embarquées ; aucun CDN.

Pour régénérer les icônes PNG à partir de `public/icons/icon.svg` : `node scripts/make-icons.mjs`.

## Tester sur un téléphone via le réseau local

1. Le téléphone et l'ordinateur sont sur le même Wi-Fi.
2. `npm run dev` (ou `npm run build && npm run preview`) : Vite affiche une adresse « Network »,
   par exemple `http://192.168.1.20:5173`. L'ouvrir sur le téléphone.
3. Si rien ne s'affiche, autoriser le port (5173 ou 4173) dans le pare-feu de l'ordinateur.

> **Important : le mode hors ligne (service worker), l'installation de la PWA et le maintien de
> l'écran allumé (Screen Wake Lock) demandent un contexte sécurisé, c'est-à-dire HTTPS ou
> `localhost`.** Ils ne fonctionnent pas via une adresse IP locale en HTTP simple
> (`http://192.168.…`). Le comptage, le swipe, les boutons et la sauvegarde, eux, fonctionnent.

Pour tester ces fonctions sur un vrai téléphone :

- **Android + Chrome** : brancher le téléphone en USB, activer le débogage USB, ouvrir
  `chrome://inspect` sur l'ordinateur, puis « Port forwarding » : `4173 → localhost:4173`.
  Sur le téléphone, ouvrir `http://localhost:4173` : c'est un contexte sécurisé.
- **iPhone ou tout appareil** : déployer sur GitHub Pages (HTTPS), voir ci-dessous.

## Déploiement sur GitHub Pages

Rien n'est déployé automatiquement. Deux possibilités :

**A. GitHub Actions (recommandé).** Dans le dépôt : *Settings → Pages → Source : GitHub Actions*,
puis ajouter `.github/workflows/pages.yml` (déjà présent dans ce dossier) :

```yaml
name: Pages
on:
  push:
    branches: [main]
  workflow_dispatch:
permissions:
  contents: read
  pages: write
  id-token: write
concurrency:
  group: pages
  cancel-in-progress: false
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 24
          cache: npm
      - run: npm ci
      - run: npm test
      - run: npm run build
      - uses: actions/upload-pages-artifact@v5
        with:
          path: dist

  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      # Contournement de https://github.com/actions/deploy-pages/issues/451 :
      # l'artefact tout juste envoyé n'est pas toujours visible immédiatement.
      - name: Attendre que l'artefact soit visible
        run: sleep 15
      - id: deployment
        uses: actions/deploy-pages@v5
```

**B. À la main.** `npm run build`, puis publier le contenu de `dist/` sur la branche `gh-pages`
(par exemple avec `npx gh-pages -d dist`) et choisir cette branche dans *Settings → Pages*.

### Mises à jour de l'application

Une nouvelle version n'est **jamais** activée automatiquement : quand elle est détectée, un point
apparaît sur « Menu » et le menu propose « Installer la mise à jour » (sur l'écran de lancement,
un bouton dédié). La page ne se recharge qu'après cet appui, jamais pendant un geste ; la partie
en cours est sauvegardée et reprise après le rechargement.

## Architecture

```
src/
  game/rules.ts      configuration par nombre de joueurs, cibles, Saison décisive, Clôture (pur)
  game/events.ts     cartes Événement, pioche et défausse (pur)
  game/reducer.ts    état + action → nouvel état ; historique, Annuler, Corriger (pur)
  game/storage.ts    sauvegarde localStorage versionnée et validée (try/catch)
  ui/swipeMath.ts    calcul pur du delta d'un swipe
  ui/swipe.ts        Pointer Events, capture, annulation, vibration
  ui/gameScreen.ts   écran de partie
  ui/wakeLock.ts     maintien de l'écran allumé
  main.ts            écrans, fenêtres, sauvegarde, mise à jour PWA
  styles.css         thème « salle obscure »
tests/               Vitest
scripts/             génération des icônes, vérification de l'interface
```

### Swipe : réglages

Constantes dans `src/ui/swipeMath.ts` :

| Constante | Valeur | Rôle |
|---|---|---|
| `DEAD_ZONE_PX` | 12 | zone morte avant le premier cran |
| `STEP_MIN_PX` / `STEP_MAX_PX` | 10 / 18 | bornes du pas |
| `REACH_FRACTION` | 0,5 | part de la hauteur du viewport pour l'amplitude maximale |

`pas = clamp((0,5 × hauteur du viewport − 12) / amplitude, 10, 18)`, calculé au début du geste,
séparément pour chaque sens (amplitude = `cible − score` vers le haut, `score` vers le bas).
En Saison décisive à 5 et 7 joueurs (cibles 39 et 37), un seul geste ne couvre pas toute l'amplitude
sur un petit écran, mais +31, la plus haute Clôture possible, reste atteignable.
Le delta est mesuré depuis le point de départ et n'est appliqué qu'au relâchement.

### Choix et écarts notés

- Les filets dorés sont décoratifs et ne désignent aucune troupe.
- Sauvegardes de l'ancienne version : une partie à 4 ou 6 joueurs est reprise ; une partie à 5 ou
  7 joueurs, jouée avec Narcisse, ne l'est pas. Une partie avec les 37 premières cartes Événement garde
  ses scores et reçoit une pioche neuve.
- `npm audit` signale 4 vulnérabilités modérées dans `glob`/`minimatch`, utilisés par
  `workbox-build` **au moment du build uniquement** (rien n'est livré dans le site). La correction
  proposée rétrograde `vite-plugin-pwa` (changement cassant) : non appliquée.
