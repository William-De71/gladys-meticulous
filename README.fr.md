# Gladys Meticulous

[English](README.md) · **Français** · [Deutsch](README.de.md) · [Español](README.es.md)

[![Licence : Apache-2.0](https://img.shields.io/badge/licence-Apache--2.0-blue.svg)](LICENSE)
[![Dernière version](https://img.shields.io/github/v/release/William-De71/gladys-meticulous?sort=semver)](https://github.com/William-De71/gladys-meticulous/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-meticulous/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-meticulous/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Meticulous pour Gladys Assistant](cover.jpg)

Intégration externe [Gladys Assistant](https://gladysassistant.com) pour la **machine à espresso Meticulous** : son état, sa température, sa pression et sa balance en direct, chaque shot avec sa courbe, les profils, et des scènes qui préchauffent la machine, chargent un profil, vous préviennent quand elle est prête et gardent la trace de vos shots.

Documentation utilisateur : [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Sans lien avec Meticulous. Écrite d’après le backend open source de la machine ([meticulous-backend](https://github.com/MeticulousHome/meticulous-backend), ses routes REST et son contrat Socket.IO) et testée contre une machine fictive et un vrai serveur Socket.IO ; pas encore contre une vraie machine ni l’émulateur officiel.

## Fonctionnalités

- **Découverte** : Gladys cherche le service Meticulous sur le réseau (mDNS `_meticulous._tcp`) ; ou saisissez l’adresse de la machine.
- **Un appareil Gladys par machine** : état, profil chargé, température de l’eau, pression, balance, chauffe, dernier shot (rendement, durée), shots réalisés.
- **En direct, sans interrogation** : l’intégration écoute les événements Socket.IO de la machine ; les états sont envoyés au changement d’état, sinon toutes les 5 s pendant un shot et toutes les minutes au repos.
- **Le lancement d’un shot est désactivé par défaut** : préchauffer, arrêter, tarer et charger un profil sont toujours permis ; démarrer et purger demandent un interrupteur.
- **5 déclencheurs**, **7 actions de scène** et **3 widgets** (ci-dessous), un bouton **Tester la connexion**.
- Quatre langues partout : anglais, français, allemand, espagnol.

## Fonctionnement

![Architecture : Gladys cherche en mDNS, le conteneur de l’intégration suit la machine par Socket.IO et la pilote par son API REST (illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "REST /api/integration/v1/* + WebSocket" --> I[conteneur gladys-meticulous]
  I -- "appareils, états modifiés, événements de scène, widgets" --> G
  G -- "mDNS _meticulous._tcp (scanNetwork)" --> M[Machine Meticulous]
  I -- "Socket.IO : status, heater_status, notification, profile" --> M
  I -- "GET /api/v1/machine, profile/list, profile/load, action, history/last" --> M
  S[(/data/state.json)] -- "machines trouvées" --> I
```

Du réveil au shot enregistré :

```mermaid
sequenceDiagram
  participant U as Utilisateur
  participant G as Gladys
  participant I as Intégration
  participant M as Machine
  I->>G: scanNetwork mdns
  G-->>I: _meticulous._tcp en 192.168.1.40:80
  I->>M: GET /api/v1/machine (numéro de série), ouverture du socket
  I->>G: appareil découvert
  U->>G: Découvrir, ajouter la machine
  G->>I: action de scène preheat (6 h 45)
  I->>M: GET /api/v1/action/preheat
  M-->>I: status « click to start »
  I->>G: événement ready_to_brew
  M-->>I: status extraction, puis idle
  I->>M: GET /api/v1/history/last
  I->>G: événement shot_finished (rendement, durée, pic)
```

### Transport

Local uniquement : la machine sur le port 80 de votre réseau, son API REST et ses événements Socket.IO. Gladys fait la recherche mDNS (le conteneur ne le peut pas). Aucune donnée ne quitte votre réseau.

## Appareils et fonctionnalités

| Fonctionnalité           | Catégorie / type               | Unité    |
| ------------------------ | ------------------------------ | -------- |
| État                     | `text` / `text`                | —        |
| Profil chargé            | `text` / `text`                | —        |
| Température de l’eau     | `temperature-sensor` / décimal | °C       |
| Pression                 | `pressure-sensor` / décimal    | bar      |
| Balance (g)              | `counter-sensor` / décimal     | — (g)    |
| Arrêt de la chauffe dans | `duration` / entier            | secondes |
| Dernier shot (g)         | `counter-sensor` / décimal     | — (g)    |
| Durée du dernier shot    | `duration` / décimal           | secondes |
| Shots réalisés           | `counter-sensor` / entier      | —        |

Toutes les fonctionnalités sont en lecture seule. Gladys n’a pas d’unité pour les grammes : les poids sont des compteurs dont le nom indique « (g) ».

## Déclencheurs, actions de scène et widgets

![Illustration générée des trois widgets : la machine à espresso avec ses tuiles, son état et ses boutons, la courbe du dernier shot, et les profils de la machine — pas une capture d’écran](docs/assets/widgets.fr.png)

| Type        | Clé                  | Usage                                                                  |
| ----------- | -------------------- | ---------------------------------------------------------------------- |
| Déclencheur | `shot_started`       | L’extraction commence                                                  |
| Déclencheur | `ready_to_brew`      | Chaude, attend un appui sur la molette                                 |
| Déclencheur | `shot_finished`      | Profil, rendement, durée, pression maximale, résumé                    |
| Déclencheur | `machine_message`    | Un message sur l’écran de la machine                                   |
| Déclencheur | `connection_changed` | Silencieuse depuis 90 s (perdue) ou rétablie                           |
| Action      | `preheat`            | Faire chauffer la machine                                              |
| Action      | `load_profile`       | Par son nom ou son début                                               |
| Action      | `start_shot`         | Démarrer, ou confirmer quand elle est prête (nécessite l’autorisation) |
| Action      | `stop`, `tare`       | Arrêter ; tarer la balance                                             |
| Action      | `purge`              | Lancer une purge (nécessite l’autorisation)                            |
| Action      | `last_shot`          | Le dernier shot, pour un message ou une réponse vocale                 |
| Widget      | `machine`            | Tuiles, état, Préchauffer, Tarer, Charger un profil, Démarrer, Arrêter |
| Widget      | `last_shot`          | La courbe du dernier shot, son rendement, sa durée et son pic          |
| Widget      | `profiles`           | Les profils, le chargé en premier, Charger un profil                   |

Exemples : en semaine à 6 h 45 → Préchauffer → Charger le profil « Italian » ; quand elle est prête à extraire → dire « Votre café est prêt » dans la cuisine ; quand un shot est terminé → envoyer `{{triggerEvent.data.summary}}` sur votre téléphone.

## Prérequis

- Gladys Assistant **5.3.0** ou plus récent (les instances plus anciennes ne peuvent pas l’installer).
- Une machine à espresso Meticulous sur le même réseau que Gladys.

## Installation

- **Depuis le store** : Intégrations → Meticulous → Installer.
- **Depuis l’URL du dépôt** : Intégrations → intégration externe → `https://github.com/William-De71/gladys-meticulous`.
- **Mode développeur** : lancez `npm start` avec les variables données par Gladys (voir Développement).

## Configuration

| Champ ou bouton                    | Défaut      | Signification                                               |
| ---------------------------------- | ----------- | ----------------------------------------------------------- |
| Trouver les machines sur le réseau | oui         | mDNS `_meticulous._tcp`, au démarrage et à chaque recherche |
| Adresses des machines (facultatif) | —           | `meticulous.local, 192.168.1.40` (port 80 par défaut)       |
| Autoriser le lancement d’un shot   | non         | Démarrage et purge depuis les scènes et les widgets         |
| Langue des textes                  | automatique | Noms des fonctionnalités et textes transmis aux scènes      |
| Tester la connexion                | —           | Cherche les machines et affiche ce que chacune répond       |

## Utilisation

1. Allumez la machine, puis appuyez sur **Tester la connexion** (Intégrations → Meticulous → Configuration).
2. **Découvrir**, puis ajoutez la machine.
3. Ajoutez les widgets **Machine à espresso**, **Dernier shot** et **Profils d’espresso** à un tableau de bord.
4. Écrivez vos scènes : préchauffage le matin, message quand elle est prête, historique de vos shots.

## Développement

```bash
npm install
npm test                       # node --test, ne touche jamais au réseau
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg depuis docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<langue>.png
```

En local, le SDK lit `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` et `GLADYS_INTEGRATION_SELECTOR` (fournis par Gladys en mode développeur), et l’intégration lit `TZ` (première estimation de la langue). `DEBUG=gladys-integration-sdk` affiche les journaux du SDK. Sans machine, le backend émulé officiel rejoue un shot enregistré : l’image `ghcr.io/meticuloushome/meticulous-backend` (lancez-la comme le fait le `docker-compose.yml` de [meticulous-backend](https://github.com/MeticulousHome/meticulous-backend)), puis saisissez `127.0.0.1:8080` dans « Adresses des machines ».

Les tests couvrent le client REST (adresses, erreurs, refus, délais), le modèle d’une machine (états, un shot complet, une session sans extraction, le shot enregistré), les appareils (champs exigés par la découverte, couples catégorie / type, unités, états), le vrai client Socket.IO contre un vrai serveur Socket.IO sur 127.0.0.1 (événements, notifications, reconnexion), les widgets (`validateWidgetContent`), le manifeste, les quatre langues, le script de release, et toute l’intégration contre le faux Gladys du SDK, une machine fictive et des sockets factices (découverte, états, déclencheurs, actions, l’interrupteur de lancement, boutons, machine perdue, redémarrage). `test/structure.test.js` fige toutes les clés que les utilisateurs enregistrent.

## Processus de release

![Pipeline de release (illustration)](docs/assets/release-pipeline.svg)

Chaque fusion sur `main` lance la CI, puis calcule la version d’après les [Conventional Commits](https://www.conventionalcommits.org/fr/) depuis le dernier tag : `feat` → mineure, `fix` / `perf` → correctif, `!` ou `BREAKING CHANGE` → majeure (une mineure sous 1.0.0) ; `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` seuls ne publient rien. La section du changelog est générée, le tag poussé, l’image multi-architecture construite, puis `main` reçoit le commit de release, la GitHub Release est créée et un dernier job vérifie l’image publique, le validateur du store et le topic.

- Le titre de la pull request devient le commit squash, puis la ligne du changelog : écrivez-le en anglais, pour l’utilisateur (`pr-title.yml` le vérifie). N’éditez jamais `CHANGELOG.md` à la main.
- La 1.0.0 est une décision : Actions → Release → Run workflow avec `release-as: 1.0.0`. `dry-run` affiche la version et les notes sans rien publier.
- **Branche protégée** : des rulesets imposent une pull request sur `main` et verrouillent les tags `v*` ; seuls le mainteneur et les deploy keys passent. La release pousse avec la deploy key de l’environnement `release` (secret `RELEASE_DEPLOY_KEY`, `main` seulement) : un run lancé depuis une autre branche ne l’obtient jamais. `build.yml` et `github-release.yml` ne démarrent pas sur un tag : la release les appelle, ou lancez-les à la main (Actions → Run workflow, avec `version` pour l’image) pour finir une release.
- Après la première release, rendez public le package `ghcr.io` (Package settings → Change visibility), sinon Gladys ne peut pas le télécharger.

## Dépannage

Voir [docs/fr.md](docs/fr.md#dépannage). Signalez les problèmes avec les versions de Gladys et de l’intégration, la version logicielle de la machine, le résultat de « Tester la connexion » et les journaux de l’intégration.

## Contribuer

Issues et pull requests bienvenues. Lancez `npm run format:check && npm run lint && npm test` avant d’ouvrir une pull request, et gardez inchangés les identifiants externes et les clés enregistrées (voir [CLAUDE.md](CLAUDE.md)).

## Sécurité

Voir [SECURITY.md](SECURITY.md) : signalez les vulnérabilités en privé. L’API de la machine n’a pas de mot de passe : toute personne sur votre réseau peut la piloter, avec ou sans Gladys. Gardez la machine sur votre réseau local et n’ouvrez jamais son port sur Internet. Le lancement d’un shot depuis Gladys est désactivé par défaut.

## Captures à venir

Les images ci-dessus sont des illustrations, pas des captures d’écran. Les vraies captures iront dans `docs/assets/screenshots/` (PNG, 1280 × 800) : `configuration.png` (découverte, interrupteur de lancement et « Tester la connexion »), `discovery.png` (la machine trouvée), `device.png` (ses fonctionnalités pendant un shot), `scene.png` (le préchauffage du matin).

## Licence

[Licence Apache 2.0](LICENSE) — voir aussi [NOTICE](NOTICE). Les éléments du protocole viennent du backend open source de la machine (GPL-3.0) ; aucun code n’a été copié. Meticulous est une marque de son propriétaire, citée ici seulement pour dire avec quelle machine fonctionne l’intégration. Merci à la documentation et au SDK de Gladys.
