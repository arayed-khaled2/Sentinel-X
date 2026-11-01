# Script de trafic réaliste

## Définition (requise par le sujet avant toute mesure de faux positifs)

| Paramètre | Valeur |
|---|---|
| Outil | `scripts/traffic_realistic.py` (Python, librairie `requests`) |
| Volume | 2 utilisateurs simulés par seconde par défaut (`--rate`) |
| Durée | 300 secondes par défaut (`--duration`) |
| Cible | `http://localhost:8080` par défaut (`--url`) |

## Ce que fait un utilisateur simulé

1. Connexion avec un compte seedé au hasard (`email` / `password`).
2. 2 à 6 actions normales choisies au hasard : dashboard, liste des tickets (avec filtre), consultation d'un ticket, recherche, lecture d'un article de la base de connaissances, profil.
3. Déconnexion.

Aucune de ces actions ne doit déclencher les règles 100101/100102/100201/100202/100300/100301 : c'est un trafic légitime, utilisé comme référence pour mesurer le taux de faux positifs au step 3.

## Lancement

```bash
pip install requests
python3 scripts/traffic_realistic.py --url http://localhost:8080 --duration 300 --rate 2
```

## À faire avant la mesure du taux de faux positifs (step 3)

Ne pas modifier ce script une fois la mesure lancée (le sujet l'exige explicitement). Lancer le script, puis compter dans le dashboard Wazuh les alertes générées pendant la fenêtre de mesure : toute alerte sur ce trafic est un faux positif.
