"""GOATrack : met à jour data/GOATrack_base.xlsx à partir des exports Hevy et de la balance.

Utilisation (depuis le dossier goatrack) :
    python outils/mettre_a_jour.py
    python outils/mettre_a_jour.py --hevy chemin/workout_data.csv --balance chemin/okok-...-weight.xls

Sans chemin, le script prend l'export le plus récent trouvé dans data/imports puis dans le dossier
Téléchargements. Il ajoute seulement ce qui manque : les séances (même heure de début) et les pesées
(même date et même heure) déjà présentes sont ignorées. Une copie de sauvegarde du fichier est faite avant.
Tout reste sur l'ordinateur : rien n'est envoyé sur internet.
"""
import argparse
import copy
import csv
import datetime as dt
import glob
import os
import re
import shutil
import sys

try:
    import openpyxl
    from openpyxl.formula.translate import Translator
except ImportError:
    sys.exit("Il manque openpyxl. Installe-le avec :  pip install openpyxl xlrd")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
XLSX = os.path.join(ROOT, "data", "GOATrack_base.xlsx")
SEARCH_DIRS = [os.path.join(ROOT, "data", "imports"), os.path.join(os.path.expanduser("~"), "Downloads")]

MOIS = {"janv": 1, "jan": 1, "févr": 2, "fevr": 2, "feb": 2, "mars": 3, "mar": 3, "avr": 4, "apr": 4, "mai": 5, "may": 5,
        "juin": 6, "jun": 6, "juil": 7, "jul": 7, "août": 8, "aout": 8, "aug": 8, "sept": 9, "sep": 9, "oct": 10,
        "nov": 11, "déc": 12, "dec": 12}
TYPES = {"normal": "normale", "failure": "échec", "warmup": "échauffement", "dropset": "dégressive"}
# Mêmes regroupements de noms que dans l'historique (voir l'onglet Journal)
RENOMMAGES = {
    "Seated Cable Row - V Grip (Cable)": "Rowing Poulie Assis - Prise en V",
    "Tirage assis à la poulie - prise en V (poulie)": "Rowing Poulie Assis - Prise en V",
    "Overhead Triceps Extension (Cable)": "Extension Triceps au-dessus de la Tête (Poulie)",
    "Extension des triceps au-dessus de la tête (câble)": "Extension Triceps au-dessus de la Tête (Poulie)",
    "Élévation latérale à un bras (câble)": "Élévation Latérale Un Bras (Poulie)",
    "Hip Trust": "Hip Thrust",
    "Tapis de Course": "Tapis Roulant",
    "Tour Du Monde (Haltère)Dumbbell Lateral Raise to Overhead Press": "Tour Du Monde (Haltère)",
    "Tirage vers le Visage": "Tirage vers Visage",
}


def categorie(titre):
    t = titre.lower()
    if "jambe" in t or "leg" in t:
        return "Jambes"
    if "super" in t or "haut du corps" in t:
        return "Haut du corps / Super set"
    if "pec" in t or "push" in t:
        return "Push (Pecs / Épaules / Triceps)"
    if "dos" in t or "pull" in t:
        return "Pull (Dos / Biceps)"
    if "cardio" in t:
        return "Cardio"
    return "Abdos / Poids du corps / Divers"


def plus_recent(motifs):
    trouves = []
    for d in SEARCH_DIRS:
        for m in motifs:
            trouves += glob.glob(os.path.join(d, m))
    return max(trouves, key=os.path.getmtime) if trouves else None


def num(v):
    if v is None:
        return None
    s = str(v).strip().replace(",", ".").replace("+", "")
    if s == "":
        return None
    try:
        return float(s)
    except ValueError:
        return None


# ---------- Lecture de l'export Hevy (workout_data.csv) ----------
def date_hevy(s):
    """« 10 déc. 2026, 17:42 » (français) ou « 10 Dec 2026, 17:42 » (anglais)."""
    m = re.match(r"^\s*(\d{1,2})\s+([^\s.]+)\.?\s+(\d{4}),?\s+(\d{1,2}):(\d{2})", s)
    if not m:
        raise ValueError(f"Date Hevy illisible : {s!r}")
    j, mo, a, h, mi = m.groups()
    mois = MOIS.get(mo.lower().rstrip("."))
    if not mois:
        raise ValueError(f"Mois inconnu dans la date Hevy : {s!r}")
    return dt.datetime(int(a), mois, int(j), int(h), int(mi))


def lire_hevy(chemin):
    seances = {}
    with open(chemin, encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f):
            debut = date_hevy(r["start_time"])
            s = seances.setdefault(debut, dict(debut=debut, fin=date_hevy(r["end_time"]) if r.get("end_time") else None,
                                               titre=r["title"].strip(), description=(r.get("description") or "").strip(), series=[]))
            original = r["exercise_title"].strip()
            s["series"].append(dict(
                exercice=RENOMMAGES.get(original, original), original=original,
                n=int(float(r["set_index"])) if r.get("set_index") else 0,
                type=TYPES.get((r.get("set_type") or "normal").strip(), "normale"),
                charge=num(r.get("weight_kg")), reps=num(r.get("reps")), distance=num(r.get("distance_km")),
                duree=num(r.get("duration_seconds")), rpe=num(r.get("rpe")), note=(r.get("exercise_notes") or "").strip(),
            ))
    return [seances[k] for k in sorted(seances)]


# ---------- Lecture de l'export de la balance (okok-...-weight.xls) ----------
COLS_BALANCE = {  # en-tête de l'export -> colonne de l'onglet Poids
    "Poids(Kg)": "Poids (kg)", "IMC": "IMC", "Degré d'obésité": "Degré d'obésité (%)", "Pourcentage de Graisse": "Graisse (%)",
    "Poids de graisse corporelle(Kg)": "Graisse (kg)", "Âge": "Âge", "Taille(Cm)": "Taille (cm)", "Protéines(%)": "Protéines (%)",
    "Muscle(%)": "Muscle (%)", "Poids musculaire": "Muscle (kg)", "Eau(%)": "Eau (%)", "Poids de l’eau(Kg)": "Eau (kg)",
    "Métabolisme": "Métabolisme (kcal)", "Os(Kg)": "Os (kg)", "Pourcentage de masse musculaire squelettique": "Muscle squelettique (%)",
    "Poids de la masse musculaire squelettique(Kg)": "Muscle squelettique (kg)", "Âge métabolique": "Âge métabolique",
    "Poids sans graisse(Kg)": "Masse maigre (kg)", "Graisse viscérale": "Graisse viscérale",
}


def lire_balance(chemin):
    try:
        import xlrd
    except ImportError:
        sys.exit("Il manque xlrd pour lire l'export de la balance. Installe-le avec :  pip install xlrd")
    sh = xlrd.open_workbook(chemin).sheet_by_index(0)
    lignes = [[str(c.value).strip() for c in sh.row(i)] for i in range(sh.nrows)]
    # Période « 2025-07-25 ~ 2026-12-15(510Jour) » : l'année de fin sert à reconstituer les années
    fin = None
    for l in lignes[:4]:
        m = re.search(r"~\s*(\d{4})-(\d{2})-(\d{2})", " ".join(l))
        if m:
            fin = dt.date(*map(int, m.groups()))
    i_tete = next(i for i, l in enumerate(lignes) if l and l[0] == "Date")
    tete = lignes[i_tete]
    annee, prec, pesees = (fin.year if fin else dt.date.today().year), None, []
    for l in lignes[i_tete + 1:]:
        if not l or not re.match(r"^\d{2}-\d{2}$", l[0]):
            continue
        mo, j = map(int, l[0].split("-"))
        if prec is not None and mo > prec:  # l'export va du plus récent au plus ancien
            annee -= 1
        prec = mo
        h, mi = map(int, l[1].split(":")[:2])
        p = {"moment": dt.datetime(annee, mo, j, h, mi)}
        vus_objectif = 0
        for k, v in zip(tete, l):
            if k == "Objectif":  # 1re colonne = écart à l'objectif, 2e = objectif
                p["Écart à l'objectif (kg)" if vus_objectif == 0 else "Objectif (kg)"] = num(v)
                vus_objectif += 1
            elif k in COLS_BALANCE:
                p[COLS_BALANCE[k]] = num(v)
        pesees.append(p)
    return sorted(pesees, key=lambda p: p["moment"])


# ---------- Écriture dans le classeur ----------
def entetes(ws):
    return {c.value: c.column for c in ws[1] if c.value}


def premiere_ligne_vide(ws, col=1):
    r = ws.max_row
    while r > 1 and ws.cell(r, col).value in (None, ""):
        r -= 1
    return r + 1


def preparer_ligne(ws, r):
    """Si la ligne n'a pas encore ses formules (au-delà des lignes préparées), on recopie celles de la ligne au-dessus."""
    for c in range(1, ws.max_column + 1):
        haut, cell = ws.cell(r - 1, c), ws.cell(r, c)
        if isinstance(haut.value, str) and haut.value.startswith("=") and cell.value in (None, ""):
            cell.value = Translator(haut.value, origin=haut.coordinate).translate_formula(cell.coordinate)
        if haut.has_style and not cell.has_style:
            cell._style = copy.copy(haut._style)


def ecrire(ws, r, col, v):
    if v is None or v == "":
        return
    preparer_ligne(ws, r)
    ws.cell(r, col).value = v


def minute(d):
    return d.replace(second=0, microsecond=0) if isinstance(d, dt.datetime) else d


def ajouter_seances(wb, seances):
    wsS, wsR, wsE = wb["Séances"], wb["Séries"], wb["Exercices"]
    hS, hR, hE = entetes(wsS), entetes(wsR), entetes(wsE)
    deja = {minute(wsS.cell(r, hS["Début"]).value) for r in range(2, wsS.max_row + 1) if wsS.cell(r, hS["ID séance"]).value}
    ids = [wsS.cell(r, hS["ID séance"]).value for r in range(2, wsS.max_row + 1)]
    prochain = int(max(v for v in ids if isinstance(v, (int, float)))) + 1
    connus = {wsE.cell(r, hE["Exercice"]).value for r in range(2, wsE.max_row + 1) if wsE.cell(r, hE["Exercice"]).value}
    rS, rR = premiere_ligne_vide(wsS), premiere_ligne_vide(wsR)
    ajoutees, nouveaux_exos = [], []
    for s in seances:
        if minute(s["debut"]) in deja:
            continue
        sid = prochain
        prochain += 1
        for col, v in [("ID séance", sid), ("Début", s["debut"]), ("Fin", s["fin"]), ("Titre", s["titre"]),
                       ("Catégorie", categorie(s["titre"])), ("Description", s["description"])]:
            ecrire(wsS, rS, hS[col], v)
        rS += 1
        for x in s["series"]:
            for col, v in [("ID séance", sid), ("Exercice", x["exercice"]), ("Exercice (nom d'origine)", x["original"]),
                           ("N° série", x["n"]), ("Type de série", x["type"]), ("Charge (kg)", x["charge"]), ("Reps", x["reps"]),
                           ("Distance (km)", x["distance"]), ("Durée (s)", x["duree"]), ("RPE (1-10)", x["rpe"]), ("Note exercice", x["note"])]:
                ecrire(wsR, rR, hR[col], v)
            rR += 1
            if x["exercice"] not in connus:
                connus.add(x["exercice"])
                nouveaux_exos.append(x["exercice"])
                rE = premiere_ligne_vide(wsE)
                ecrire(wsE, rE, hE["Exercice"], x["exercice"])
                ecrire(wsE, rE, hE["Groupe musculaire"], "À classer")
        ajoutees.append(s)
    return ajoutees, nouveaux_exos


def ajouter_pesees(wb, pesees):
    ws = wb["Poids"]
    h = entetes(ws)
    deja = set()
    for r in range(2, ws.max_row + 1):
        d, t = ws.cell(r, h["Date"]).value, ws.cell(r, h["Heure"]).value
        if isinstance(d, dt.datetime) and isinstance(t, (dt.time, dt.datetime)):
            t = t.time() if isinstance(t, dt.datetime) else t
            deja.add(dt.datetime.combine(d.date(), t).replace(second=0))
    r = premiere_ligne_vide(ws)
    ajoutees = []
    for p in pesees:
        m = minute(p["moment"])
        if m in deja:
            continue
        ecrire(ws, r, h["Date"], dt.datetime(m.year, m.month, m.day))
        ecrire(ws, r, h["Heure"], m.time())
        for k, v in p.items():
            if k in h and k not in ("Date", "Heure"):
                ecrire(ws, r, h[k], v)
        r += 1
        ajoutees.append(p)
    return ajoutees


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--hevy", help="export Hevy (workout_data.csv)")
    ap.add_argument("--balance", help="export de la balance (okok-...-weight.xls)")
    ap.add_argument("--fichier", default=XLSX, help="classeur GOATrack à mettre à jour")
    a = ap.parse_args()

    if not os.path.exists(a.fichier):
        sys.exit(f"Classeur introuvable : {a.fichier}")
    hevy = a.hevy or plus_recent(["workout_data*.csv"])
    balance = a.balance or plus_recent(["okok-*-weight.xls", "*weight*.xls"])
    if not hevy and not balance:
        sys.exit("Aucun export trouvé. Mets workout_data.csv (Hevy) et/ou l'export .xls de la balance dans data/imports "
                 "ou dans Téléchargements, puis relance.")

    seances = lire_hevy(hevy) if hevy else []
    pesees = lire_balance(balance) if balance else []

    dossier = os.path.join(os.path.dirname(os.path.abspath(a.fichier)), "sauvegardes")
    os.makedirs(dossier, exist_ok=True)
    nom = os.path.splitext(os.path.basename(a.fichier))[0]
    sauvegarde = os.path.join(dossier, f"{nom}_{dt.datetime.now():%Y-%m-%d_%Hh%M}.xlsx")
    shutil.copy2(a.fichier, sauvegarde)

    wb = openpyxl.load_workbook(a.fichier)
    s_ajout, exos = ajouter_seances(wb, seances)
    p_ajout = ajouter_pesees(wb, pesees)
    if s_ajout or p_ajout:
        wb.calculation.fullCalcOnLoad = True  # Excel recalcule toutes les formules à l'ouverture
        wb.save(a.fichier)
    else:
        os.remove(sauvegarde)

    print()
    print(f"Export Hevy    : {hevy or 'aucun'}")
    print(f"Export balance : {balance or 'aucun'}")
    print()
    print(f"Séances ajoutées : {len(s_ajout)}")
    for s in s_ajout:
        print(f"  + {s['debut']:%d/%m/%Y %H:%M}  {s['titre']}  ({len(s['series'])} séries)")
    print(f"Pesées ajoutées  : {len(p_ajout)}")
    for p in p_ajout:
        print(f"  + {p['moment']:%d/%m/%Y %H:%M}  {p.get('Poids (kg)')} kg")
    if exos:
        print()
        print("Nouveaux exercices à classer (onglet Exercices, colonne Groupe musculaire) :")
        for e in exos:
            print(f"  - {e}")
    print()
    if s_ajout or p_ajout:
        print(f"Fichier mis à jour : {a.fichier}")
        print(f"Sauvegarde         : {sauvegarde}")
        print("Dernière étape : dans GOATrack, onglet Données, réimporte le fichier.")
    else:
        print("Rien de nouveau : le fichier est déjà à jour.")


if __name__ == "__main__":
    main()
