# Adressage & Masques CIDR

Présentation interactive en 7 étapes et simulateur libre pour enseigner et manipuler le calcul d’adressage **IPv4 / CIDR** (`/24`, `/25`, `/26` et tout préfixe de `/0` à `/32`) au gymnase.

L’application fonctionne entièrement en HTML, CSS et JavaScript natif (sans dépendance d’exécution externe ni moteur WebGL).

## Fonctionnalités

- **Établi binaire 32 bits sur deux lignes** :
  - Ligne supérieure pour les 32 bits de l’adresse IPv4 et ligne inférieure alignée bit à bit pour le masque binaire (`1` = Réseau, `0` = Hôte).
  - Cubes 3D CSS à 4 faces pivotant sur `rotateX` à chaque changement de valeur (`0` ↔ `1`).
  - Barrière jaune CIDR coulissante séparant la partie Réseau de la partie Hôte et plaques décimales par octet avec décomposition en puissances de 2.
- **Démonstration interactive en classe (étapes 1 à 7)** :
  - Clic sur n’importe lequel des 32 bits de l’IP pour inverser sa valeur (étapes 1 à 7).
  - Clic sur n’importe lequel des 32 bits du masque pour déplacer la coupure `/n` tout en conservant un masque CIDR contigu valide (étapes 2 à 7).
  - Bouton **Réinitialiser** dès qu’un exemple de cours est modifié.
  - Animation pas à pas des 5 adresses clés (`IP choisie` → `Adr. Réseau` → `1ère util.` → `Dernière util.` → `Diffusion`) et vue récapitulative interactive `/24` vs `/25` vs `/26`.
- **Simulateur libre (étape 7)** :
  - Saisie d’adresse IPv4, collage direct au format `IP/CIDR` (ex. `172.16.45.200/22`), curseur et champ `/n` de `/0` à `/32` (y compris `/0`, `/31` RFC 3021 et `/32`).
  - Frise proportionnelle des sous-réseaux de l’octet critique (cliquable pour déplacer l’IP d’un bloc à l’autre) avec marqueurs `Réseau`, `1ère`, `Dern.` et `Diff`.
  - Décomposition pédagogique en 5 onglets (`Binaire`, `Réseau`, `Diffusion`, `Hôtes`, `Capacité`) et validation accessible des champs.
- **Thème clair/sombre et accessibilité** :
  - Thème clair par défaut avec bascule clair/sombre dans la barre supérieure (`color-scheme`, `light-dark()` et persistance `localStorage`).
  - Navigation clavier au ruban binaire (`Tab`), inspection en ligne au survol/focus et changement d’étape avec les flèches `←` / `→`.

## Démarrage rapide

```sh
npm install
npm run dev
```

## Scripts disponibles

- `npm run dev` : lance le serveur de développement Vite.
- `npm run build` : génère le build de production dans `dist/`.
- `npm run preview` : prévisualise le build de production.
- `npm test` : exécute les tests unitaires Node (`node --test tests/*.test.js`).

## Structure du projet

```text
.
├── index.html                   # Structure HTML, métadonnée color-scheme et anti-FOUC
├── package.json
├── src/
│   ├── main.js                  # État de l’application, événements, thèmes et séquences
│   ├── styles.css               # Thèmes clair/sombre, cubes 3D CSS et mise en page responsive
│   ├── network/
│   │   └── cidr.js              # Moteur de calcul IPv4 / CIDR non signé 32 bits
│   ├── presentation/
│   │   └── chapters.js          # Contenu et configuration des 7 étapes
│   └── ui/
│       ├── CidrBoard.js         # Composant interactif des 32 bits, masque, barrière et sous-réseaux
│       ├── formValidation.js    # Validation accessible des champs du simulateur
│       └── icons.js             # Icônes SVG Lucide (16 px)
└── tests/
    └── cidr.test.js             # Tests unitaires du moteur CIDR
```
