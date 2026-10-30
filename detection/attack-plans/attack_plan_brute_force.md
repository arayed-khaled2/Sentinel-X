## Attack Plan - Force brute d'authentification

### Rules of engagement
Attaques strictement limitées à l'instance locale dockerisée.
Aucune cible tierce, aucun scan réseau hors du périmètre défini.
Ne pas altérer la disponibilité du service. Limiter la fréquence des requêtes pour éviter un déni de service.

### Scope
- Endpoint : POST /login
- Hôte cible : http://localhost:8080 (ou http://app:8080 sur le réseau Docker)

### Attack vectors
Attaque par force brute d'authentification (credential stuffing / attaque par dictionnaire sur l'endpoint de connexion).

### Tools used
- curl
- hydra (ou script de test dédié)

### Success criteria
Le système de détection doit générer une alerte avec une sévérité >= 12 et la règle ID 100102 dans un délai maximal de 2 minutes après le lancement (déclenchement après 5 échecs depuis la même adresse IP source).

### Stop criteria
- Alerte de détection générée (règle ID 100102 déclenchée dans le tableau de bord Wazuh).
- Durée maximale atteinte (5 minutes).
- L'application ne répond plus ou des erreurs HTTP 5xx inattendues apparaissent.

### MITRE ATT&CK mapping
Targeted technique: T1110.001 - Brute Force: Password Guessing.
