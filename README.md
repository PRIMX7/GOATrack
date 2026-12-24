# GOATrack 🐐

Suivi du poids, de la composition corporelle et des séances de sport, avec un système de niveaux pour devenir le GOAT.

## Utilisation

1. Ouvre `index.html` dans un navigateur récent (Chrome, Edge, Firefox ou Safari). Un double-clic suffit, aucun serveur ni installation n'est nécessaire.
2. Choisis ton fichier `GOATrack_base.xlsx`.
3. Les données restent enregistrées dans le navigateur. Pour les mettre à jour, complète le fichier dans Excel puis réimporte-le depuis l'onglet **Données**.

Le fichier est lu dans le navigateur : rien n'est envoyé sur internet.

## Sur téléphone (recommandé)

GOATrack s'installe comme une app : ouvre son adresse dans Chrome, puis **Plus → Installer l'app** (ou menu ⋮ → « Installer l'application »). Elle fonctionne ensuite hors connexion.

- **Première fois** : onglet Données → « Restaurer depuis un fichier Excel » → choisis ta sauvegarde `GOATrack_base.xlsx` (par exemple depuis Google Drive).
- **Chaque semaine** : exporte depuis Hevy (Profil → Réglages → Exporter et importer des données → Exporter les entraînements) et depuis l'app de la balance, puis onglet Données → « Choisir les exports ». Seules les séances et pesées absentes sont ajoutées.
- **Texte Hevy** : dans Hevy, Partager → Copier le texte, puis onglet Données → colle-le dans le cadre. L'app affiche les séances lues, propose d'ajouter durée et fréquence cardiaque, et ignore celles déjà présentes. Un export .csv importé plus tard complète la durée manquante.
- **Sommeil** : une fois par semaine, onglet Données → Saisie rapide → Sommeil : recopie l'heure de coucher, l'heure de lever et le score de tes 7 dernières nuits (écran Sommeil de Samsung Health). L'onglet Sommeil montre la durée, les horaires, la régularité et le lien avec tes séances.
- **Historique du sommeil** : export Samsung Health (Réglages → Télécharger les données personnelles), puis « Choisir les exports » avec les trois fichiers `…shealth.sleep…`, `…sleep_stage…` et `…vitality_score…`. Seules les nuits mesurées par la montre sont ajoutées, une par jour de réveil ; les heures saisies à la main sont conservées.
- **Saisie rapide** (onglet Données) : mensurations, événements, objectifs. Fréquence cardiaque et ressenti : dans la fiche de chaque séance.
- **Sauvegarde** : onglet Données → « Envoyer vers Drive » (ou « Télécharger le fichier »). Un rappel s'affiche dans « À faire » sur l'accueil quand des modifications ne sont pas sauvegardées.

Les données restent dans le navigateur du téléphone (IndexedDB). Elles disparaissent si tu effaces les données du navigateur ou changes de téléphone : la sauvegarde Excel sert à les retrouver, sur téléphone comme sur PC.

### Mettre l'app en ligne (GitHub Pages)

1. Sur GitHub : Settings → Pages → *Deploy from a branch* → choisis la branche du projet et le dossier `/ (root)` → Save.
2. L'adresse s'affiche au bout d'une minute ou deux : ouvre-la sur le téléphone et installe l'app.

Seul le code est publié : le dossier `data/` et les fichiers Excel/CSV ne sont jamais envoyés sur GitHub.

## Sur PC (méthode d'origine)

Toujours possible, avec le script :

1. **Hevy** : Profil → Réglages → Exporter et importer des données → Exporter les entraînements. Le fichier `workout_data.csv` arrive dans Téléchargements.
2. **Balance** (facultatif) : exporte tes mesures depuis l'app de la balance (fichier `okok-…-weight.xls`) et mets-le aussi dans Téléchargements.
3. Double-clique sur `outils/mettre_a_jour.bat` (ou lance `python outils/mettre_a_jour.py`).
   Le script ajoute à `data/GOATrack_base.xlsx` uniquement les séances et les pesées qui manquent, et garde une sauvegarde dans `data/sauvegardes/`.
4. Dans l'app, onglet **Données**, réimporte le fichier.

Le script cherche les exports dans `data/imports/` puis dans Téléchargements, et prend le plus récent. Les nouveaux exercices sont ajoutés « À classer » : choisis leur groupe musculaire dans l'onglet Exercices du fichier. La fréquence cardiaque n'est pas dans l'export Hevy : elle se saisit à la main (colonne FC moyenne de l'onglet Séances).

Dépendances : Python 3 avec `openpyxl` et `xlrd` (installées automatiquement par le `.bat` si besoin).

## Onglets

- **Accueil** : poids du jour sur sa montagne (le relief est la courbe de poids, le drapeau est l'objectif), sommeil, niveau GOAT, « À faire » (ce qui reste à saisir ou importer) et « À retenir » (à surveiller, puis ce qui va bien).
- **Poids** : un seul grand graphique coloré par phase (plus haut, plus bas, objectif, événements), avec dessous la liste des mesures de composition ; toucher une ligne l'affiche dans le graphique, glisser le doigt donne la valeur de chaque date. Même principe pour les mensurations.
- **Séances** : semaine en cours, barres par type de séance (chaque type a sa couleur et sert de filtre), calendrier ou muscles, dernières séances.
- **Exercices** : un graphique par exercice (1RM estimé, charge max, reps, poids soulevé), comparaison avec le poids, derniers records et liste filtrable par muscle.
- **Niveau GOAT** : XP, niveaux et badges.
- **Données** : une carte « Ajouter » (poids, sommeil, séance, mensurations, événement, objectif), avec le minimum visible et toutes les mesures en option ; import de fichiers ; sauvegarde Excel.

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
- `js/xls-reader.js` : lecture de l'export de la balance (ancien format .xls)
- `js/xlsx-writer.js` : création de la sauvegarde Excel
- `js/sync.js` : imports Hevy et balance, sauvegarde
- `manifest.webmanifest`, `sw.js`, `icons/` : installation sur téléphone et fonctionnement hors ligne
- `js/model.js` : calculs, records, niveaux et badges
- `js/charts.js` : graphiques SVG
- `js/app.js` : onglets et vues
