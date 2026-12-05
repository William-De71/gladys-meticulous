# Meticulous

## Présentation

Cette intégration amène votre **machine à espresso Meticulous** dans Gladys. Elle suit la machine en direct (état, température de l’eau, pression, balance, profil chargé, chauffe), garde le dernier shot (rendement, durée, pression maximale, courbe) et permet à vos scènes de préchauffer la machine, de charger un profil, de tarer la balance, de l’arrêter et, si vous l’autorisez, de lancer un shot.

Usages typiques : préchauffer la machine quand le réveil sonne, être prévenu à voix haute quand elle est chaude et vous attend, garder une trace de chaque shot, afficher la courbe du dernier shot sur le tableau de bord.

Tout reste sur votre réseau : Gladys dialogue directement avec la machine, avec la même API que l’application Meticulous. Ni compte ni cloud.

## Prérequis

- Gladys Assistant 5.3.0 ou plus récent.
- Une machine à espresso Meticulous connectée au même réseau que Gladys (Wi-Fi configuré dans l’application Meticulous).
- Facultatif : son adresse (`meticulous.local`, ou l’adresse IP affichée dans les réglages Wi-Fi de la machine) si la découverte ne la trouve pas.

## Configuration

1. **Trouver les machines sur le réseau** : activé par défaut. Gladys parcourt le réseau local (mDNS, service `_meticulous._tcp`) au démarrage et à chaque recherche.
2. **Adresses des machines** : facultatif avec la découverte. Adresses séparées par des virgules, par exemple `meticulous.local` ou `192.168.1.40` (port 80 si vous ne l’indiquez pas).
3. **Autoriser le lancement d’un shot** : désactivé par défaut. Gladys peut toujours préchauffer, arrêter, tarer et charger un profil ; lancer un shot ou une purge fait couler de l’eau, d’où cet interrupteur. Activez-le seulement si vous préparez la tasse et le café avant que vos scènes ne lancent la machine.
4. **Langue des textes** : la langue des noms de fonctionnalités et des textes transmis aux scènes. Automatique suit la langue du dernier widget affiché.
5. Appuyez sur **Tester la connexion** : l’intégration cherche les machines et affiche ce que chacune répond (état, profils, shots).

## Utilisation

### Appareils

Ouvrez **Découvrir** : chaque machine devient un appareil Gladys, nommé comme dans l’application Meticulous. Toutes les fonctionnalités sont en lecture seule ; la machine se pilote par les scènes et les boutons des widgets.

| Fonctionnalité           | Signification                                                                                  |
| ------------------------ | ---------------------------------------------------------------------------------------------- |
| État                     | Au repos, Préchauffage, Chauffe, Prête à extraire, Extraction, Fin du shot, Purge, Hors ligne… |
| Profil chargé            | Le profil que lancera le prochain shot                                                         |
| Température de l’eau     | °C                                                                                             |
| Pression                 | bar, en direct pendant un shot                                                                 |
| Balance (g)              | Le poids sur la balance, au gramme près                                                        |
| Arrêt de la chauffe dans | Secondes avant que la chauffe ne se coupe seule après un préchauffage (0 : coupée)             |
| Dernier shot (g)         | Le rendement du dernier shot                                                                   |
| Durée du dernier shot    | Secondes                                                                                       |
| Shots réalisés           | Le nombre de shots enregistrés par la machine                                                  |

Pendant un shot, les valeurs sont envoyées toutes les 5 secondes ; au repos, toutes les minutes. Un changement d’état est envoyé tout de suite.

### Widgets du tableau de bord

![Illustration générée des trois widgets : la machine à espresso avec ses tuiles, son état et ses boutons, la courbe du dernier shot, et les profils de la machine — pas une capture d’écran](https://raw.githubusercontent.com/William-De71/gladys-meticulous/main/docs/assets/widgets.fr.png)

- **Machine à espresso** : température de l’eau, pression et balance, l’état, le profil chargé, la chauffe et le dernier shot ; boutons **Préchauffer**, **Tarer**, **Charger un profil** (à choisir dans une liste) et **Démarrer** (si autorisé, avec confirmation) ou **Arrêter** pendant un shot.
- **Dernier shot** : la courbe du dernier shot (pression, débit et poids ; le poids est divisé par 10 pour partager l’échelle), son rendement, sa durée et sa pression maximale.
- **Profils d’espresso** : les profils de la machine, le profil chargé en premier, avec leur température, leur poids cible et leur nombre de shots, et un bouton **Charger un profil**.

Chaque widget peut être lié à une machine (réglage « Machine ») ; vide, il affiche la première.

### Scènes

Déclencheurs :

- **Shot lancé** : l’extraction commence.
- **Prête à extraire** : l’eau est chaude et la machine attend un appui sur la molette.
- **Shot terminé** : le shot est fini et enregistré, avec son profil, son rendement (g), sa durée (s), sa pression maximale (bar) et un résumé tout prêt (« Italian : 36,2 g en 28 s, jusqu’à 9,1 bar. »).
- **Message de la machine** : la machine affiche un message sur son écran.
- **Connexion perdue ou rétablie** : la machine ne répond plus depuis 90 secondes (éteinte, Wi-Fi) ou répond de nouveau.

Actions : **Préchauffer**, **Charger un profil** (par son nom, ou son début), **Lancer un shot** (nécessite « Autoriser le lancement d’un shot » ; quand la machine attend l’appui, l’action confirme le départ), **Arrêter**, **Tarer la balance**, **Purger** (nécessite « Autoriser le lancement d’un shot ») et **Lire le dernier shot** (pour un message ou une réponse vocale).

Exemples :

- En semaine à 6 h 45 → Préchauffer → Charger le profil « Italian ».
- Quand la machine est prête à extraire → dire « Votre machine à café est prête » dans la cuisine.
- Quand un shot est terminé → envoyer `{{triggerEvent.data.summary}}` sur votre téléphone.

### Transport

Local uniquement : l’intégration joint la machine sur le port 80 de votre réseau, la lit par son API REST et reçoit ses événements en direct par Socket.IO (WebSocket). Gladys fait lui-même la recherche mDNS, que le conteneur de l’intégration ne peut pas faire. L’API de la machine n’a pas de mot de passe : toute personne sur votre réseau peut la piloter, avec ou sans Gladys.

## Dépannage

- **« Aucune machine trouvée »** : la découverte n’a rien trouvé. Vérifiez que la machine est allumée et sur le même réseau, ou saisissez son adresse dans « Adresses des machines ».
- **« aucune ne répond pour l’instant »** : la machine est éteinte ou en veille ; l’intégration se reconnecte seule à son retour.
- **« Démarrage depuis Gladys désactivé »** : activez « Autoriser le lancement d’un shot » dans la configuration.
- **« La machine a refusé »** : la machine est occupée (on ne charge pas un profil pendant un shot) ou une alarme est levée (un moteur trop sollicité doit se reposer) : regardez son écran.
- **Le poids semble faux** : tarez la balance (bouton **Tarer**) avec une tasse vide.
- Pour signaler un problème : les versions de Gladys et de l’intégration, le résultat de « Tester la connexion » et les journaux de l’intégration (Intégrations → Meticulous).
