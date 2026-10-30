## Attack Plan - Scan Web et Fuzzing

### Rules of engagement
Attaques strictement limitées à l'instance locale dockerisée.
Aucune cible tierce, aucun scan réseau hors du périmètre défini.
Volume de requêtes calibré pour tester les seuils de détection sans saturer l'hôte.

### Scope
- Endpoints : Chemins sensibles, fichiers de sauvegarde, fichiers de configuration, interfaces d'administration (ex : /.env, /.git/config, /admin, /wp-login.php, /backup.sql)
- Hôte cible : http://localhost:8080 (ou http://app:8080 sur le réseau Docker)

### Attack vectors
Énumération de répertoires, découverte de fichiers sensibles, fuzzing d'endpoints provoquant des réponses HTTP 404 consécutives.

### Tools used
- curl
- ffuf
- gobuster

### Success criteria
Le système de détection doit générer une alerte avec une sévérité >= 8 et la règle ID 100301 dans un délai maximal de 1 minute après le lancement (déclenchement après 5 réponses not_found / 404 depuis la même adresse IP source en moins de 60 secondes).

### Stop criteria
- Alerte de détection générée (règle ID 100301 déclenchée dans le tableau de bord Wazuh).
- Durée maximale atteinte (5 minutes).
- Congestion réseau ou saturation anormale du processeur hôte.

### MITRE ATT&CK mapping
Targeted technique: T1595.002 - Active Scanning: Vulnerability Scanning.
