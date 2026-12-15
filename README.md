# GOATrack 🐐

Suivi du poids, de la composition corporelle et des séances de sport, avec un système de niveaux pour devenir le GOAT.

## Utilisation

1. Ouvre `index.html` dans un navigateur récent (Chrome, Edge, Firefox ou Safari). Un double-clic suffit, aucun serveur ni installation n'est nécessaire.
2. Choisis ton fichier `GOATrack_base.xlsx`.
3. Les données restent enregistrées dans le navigateur. Pour les mettre à jour, complète le fichier dans Excel puis réimporte-le depuis l'onglet **Données**.

Le fichier est lu dans le navigateur : rien n'est envoyé sur internet.

## Onglets

- **Accueil** : poids actuel, progression vers l'objectif, niveau GOAT, chiffres clés, points à retenir, dernières séances et derniers records.
- **Poids** : courbe de poids, plus bas et plus haut, composition corporelle (graisse, masse maigre, muscle, eau, métabolisme…) et toutes les pesées.
- **Séances** : calendrier, fréquence, volume, types de séance, groupes musculaires, jours d'entraînement et historique détaillé.
- **Exercices** : progression par exercice (1RM estimé et charge max) et tableau de tous les records.
- **Niveau GOAT** : XP, niveaux et badges.
- **Données** : import du fichier et effacement des données du navigateur.

## Calculs

- Volume = charge × reps, échauffement compris.
- 1RM estimé (formule d'Epley) = charge × (1 + reps / 30), pour les séries de travail de 1 à 12 reps. Un record est un 1RM estimé supérieur au meilleur précédent sur le même exercice.
- XP : 10 par séance, 1 par tonne soulevée, 5 par record, 2 par pesée.

## Données personnelles

Le dossier `data/` et les fichiers Excel ou CSV sont exclus de Git (voir `.gitignore`).

## Structure

- `index.html` : la page
- `css/style.css` : le style (thèmes clair et sombre)
- `js/xlsx-reader.js` : lecture du fichier Excel, sans dépendance
- `js/model.js` : calculs, records, niveaux et badges
- `js/charts.js` : graphiques SVG
- `js/app.js` : onglets et vues
