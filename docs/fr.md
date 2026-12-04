# Green Planet Energy

Les prix dynamiques de l'électricité de [Green Planet Energy](https://green-planet-energy.de)
(tarif Ökostrom flex, Allemagne) dans Gladys : le prix du quart d'heure en cours,
les chiffres du jour et du lendemain, le signal éolien des parcs de Green Planet
Energy, une courbe des prix, des déclencheurs de scène pour lancer vos appareils
quand l'électricité est la moins chère, et un contrat d'énergie qui chiffre votre
consommation.

Cette intégration n'a aucun lien avec Green Planet Energy. Elle a été développée
sans contrat Green Planet Energy ni compteur réel, sur de vraies réponses du point
d'accès public des prix : vos retours sont les bienvenus.

## Présentation

Green Planet Energy publie, sans compte ni clé, sur la page des prix de son espace
client :

- le **prix facturé par kWh** du tarif dynamique Ökostrom flex, pour chaque quart
  d'heure : le prix de la bourse EPEX day-ahead plus une part fixe prévue par le
  contrat ;
- le **signal éolien** : l'écart entre la production de ses propres éoliennes et la
  moyenne du jour, en %. À partir de +20 %, Green Planet Energy parle de surplus.

Les prix du lendemain sont publiés en début d'après-midi. Toutes les heures sont en
heure allemande, et une journée va de minuit à minuit en Allemagne, quel que soit le
fuseau de votre Gladys.

## Prérequis

- Gladys Assistant 5.3.0 ou plus récent.
- Un accès à Internet depuis Gladys vers `mein.green-planet-energy.de`.
- Rien d'autre : ni compte, ni clé d'API, ni matériel. Les prix sont ceux du tarif
  Ökostrom flex ; le prix de base de votre contrat n'est pas publié.

## Installation

1. Dans Gladys, ouvrez **Intégrations → Installer depuis GitHub** et saisissez
   `https://github.com/guim31/gladys-green-planet-energy`.
2. Ouvrez l'intégration, vérifiez la configuration, enregistrez.
3. Ouvrez l'onglet **Découverte** et ajoutez l'appareil **Green Planet Energy**.
4. Sur un tableau de bord, ajoutez le widget **Prix de l'électricité**.
5. Facultatif : sur votre compteur électrique, créez un contrat **Ökostrom flex**
   (voir plus bas).

## Configuration

| Champ                              | Défaut   | Rôle                                                                     |
| ---------------------------------- | -------- | ------------------------------------------------------------------------ |
| Langue des noms de fonctionnalités | Français | Utilisée quand l'appareil est ajouté : les noms ne changent plus ensuite |

Le bouton **Relever les prix maintenant** interroge Green Planet Energy tout de
suite et affiche ce qu'il publie pour aujourd'hui et demain : utile pour vérifier la
connexion.

## L'appareil Green Planet Energy

Un seul appareil, en lecture seule, actualisé par l'intégration elle-même chaque
minute (les prix sont lus chez Green Planet Energy une fois par heure).

| Fonctionnalité                    | Type     | Valeur                                                 |
| --------------------------------- | -------- | ------------------------------------------------------ |
| Prix actuel (€/kWh)               | Prix     | Prix du quart d'heure en cours                         |
| Prix moyen du jour (€/kWh)        | Prix     | Moyenne des quarts d'heure de la journée               |
| Prix min du jour (€/kWh)          | Prix     | Quart d'heure le moins cher de la journée              |
| Prix max du jour (€/kWh)          | Prix     | Quart d'heure le plus cher de la journée               |
| Heure la moins chère du jour      | Texte    | Début du quart d'heure le moins cher, `HH:MM`          |
| Prix moyen de demain (€/kWh)      | Prix     | Dès que le lendemain est publié                        |
| Prix min de demain (€/kWh)        | Prix     | Dès que le lendemain est publié                        |
| Prix max de demain (€/kWh)        | Prix     | Dès que le lendemain est publié                        |
| Heure la moins chère demain       | Texte    | `HH:MM`, ou « Pas encore publié »                      |
| Signal vent (% / moyenne du jour) | Compteur | Production des éoliennes comparée à la moyenne du jour |
| Surplus éolien                    | Binaire  | Allumé quand le signal éolien atteint +20 % ou plus    |

Gladys n'a pas d'unité €/kWh : les prix s'affichent en euros, le nom dit par quoi.
Les prix de demain gardent les valeurs de la dernière publication jusqu'à la
suivante : le matin, ce sont celles de la journée commencée.

## Widget du tableau de bord

**Prix de l'électricité** affiche trois tuiles (maintenant, moyenne du jour, signal
éolien), la courbe des prix du jour et du lendemain avec le quart d'heure le moins
cher et le plus cher de chaque jour et un trait à l'heure actuelle, puis l'heure la
moins chère du jour et du lendemain, la moyenne de demain et l'état du vent. Deux
réglages du widget masquent les prix de demain et le signal éolien.

## Déclencheurs de scène

Deux déclencheurs, dans l'éditeur de scènes sous **Green Planet Energy**. Ils
regardent les quarts d'heure de la journée en cours (de minuit à minuit).

### Le moment le moins cher du jour commence

Se déclenche une fois par jour, au début de la plage de quarts d'heure consécutifs
la moins chère du jour. Choisissez la durée : 15 ou 30 minutes, 1, 2, 3, 4, 6 ou
8 heures. Variables : prix moyen de la plage, heure de début et de fin.

### Le prix passe sous un seuil

Se déclenche quand le quart d'heure qui commence est sous le seuil alors que le
précédent ne l'était pas : une fois par passage, pas à chaque quart d'heure sous le
seuil. Choisissez le seuil, de 0,00 à 1,50 €/kWh par pas de 0,05. Variables : prix,
heure de début, et jusqu'à quand le prix reste sous le seuil (d'après les prix
publiés).

Les déclencheurs partent au début du quart d'heure, avec 5 minutes de retard au plus
(redémarrage de Gladys ou de l'intégration) : un quart d'heure commencé depuis plus
longtemps ne déclenche rien.

## Contrat d'énergie

L'intégration alimente un calendrier de prix, `green-planet-energy-flex`, avec
chaque prix au quart d'heure qu'elle lit (hier, aujourd'hui et demain), et propose
un modèle de contrat, **Green Planet Energy Ökostrom flex**. Dans Gladys, créez un
contrat sur votre compteur électrique à partir de ce modèle : Gladys calcule alors
le coût de votre consommation avec le prix de chaque quart d'heure, comme pour ses
propres contrats.

Le modèle demande deux valeurs : votre **prix de base mensuel** (Grundpreis, en € par
mois TTC, indiqué sur votre contrat ; 0 par défaut) et un **prix quand aucun n'est
connu**, utilisé pour un quart d'heure sans prix publié (0,35 €/kWh par défaut).
Votre consommation doit venir d'un compteur électrique suivi par le module énergie
de Gladys.

## Exemples de scènes

- **Lave-vaisselle pendant les 3 heures les moins chères** : déclencheur _Le moment
  le moins cher du jour commence_, 3 heures → allumer la prise du lave-vaisselle.
- **Recharger la voiture quand ça devient bon marché** : déclencheur _Le prix passe
  sous un seuil_, 0,30 €/kWh → allumer la borne ; une seconde scène quand _Prix
  actuel_ dépasse 0,35 → l'éteindre.
- **Profiter du vent** : quand _Surplus éolien_ s'allume → envoyer un message « Les
  éoliennes de Green Planet Energy produisent plus que d'habitude ».

## Actualisation et usage de l'API

Green Planet Energy ne publie aucun quota pour ce point d'accès de son espace
client. L'intégration le ménage :

- une requête par heure au plus pour les prix (d'hier à demain), échecs compris ;
  les derniers prix connus restent utilisés entre-temps (les prix sont connus un
  jour à l'avance). **Relever les prix maintenant** les lit tout de suite, mais pas
  deux fois en 5 minutes ;
- une requête toutes les 3 heures pour le signal éolien du jour, plus une juste
  après minuit, aucune tant que le point d'accès est en échec.

Les états ne sont publiés que lorsqu'ils changent, avec un rappel toutes les 6 heures.

## Dépannage

- **« Green Planet Energy est injoignable »** dans l'écran de configuration : Gladys
  n'a pas accès à Internet, ou l'espace client est en panne. Les derniers prix connus
  restent utilisés ; appuyez sur **Relever les prix maintenant** pour réessayer.
- **« ne publie aucun prix pour aujourd'hui »** : l'espace client a répondu sans prix
  pour la journée. L'intégration réessaie chaque heure.
- **Aucune valeur sur l'appareil** : ajoutez d'abord l'appareil depuis l'onglet
  Découverte ; ses valeurs arrivent aussitôt.
- **Pas de signal éolien** : il est lu à part ; en cas d'échec, les prix continuent
  et les fonctionnalités du vent gardent leur dernière valeur.
- **Logs de débogage** : définissez `LOG_LEVEL=debug` sur le conteneur pour voir
  chaque actualisation.

## Limites

- Allemagne uniquement, prix du tarif Ökostrom flex. La part fixe de votre propre
  contrat peut différer de celle affichée par l'espace client.
- Le point d'accès est celui de l'espace client, pas une API documentée : Green
  Planet Energy peut le changer sans prévenir.
- Les déclencheurs ne regardent que la journée en cours : une plage la moins chère ne
  passe jamais minuit.
- Lecture seule : l'intégration ne commande rien elle-même.
- Les noms des fonctionnalités sont fixés à l'ajout de l'appareil ; changer la langue
  ensuite ne les renomme pas.
- Développée sans contrat Green Planet Energy : les coûts du contrat d'énergie n'ont
  pas été comparés à une vraie facture.
