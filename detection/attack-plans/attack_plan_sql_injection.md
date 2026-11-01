## Attack Plan - Injection SQL

### Rules of engagement
Attaques strictement limitées à l'instance locale dockerisée.
Aucune cible tierce, aucun scan réseau hors du périmètre défini.
Injections en lecture seule uniquement. Aucune instruction destructive (DROP, DELETE) sur les tables applicatives.

### Scope
- Endpoints : POST /tickets/search (LIKE), GET /tickets?status= (WHERE) -- authentification requise au prealable
- Hôte cible : http://localhost:8080 (ou http://app:8080 sur le réseau Docker)
- Compte de test : admin@supportdesk.local / Admin_123

### Attack vectors
Injection SQL via les paramètres URL et le corps de requête HTTP (contournement par tautologie ' OR 1=1, UNION SELECT, extraction du schéma d'information).

### Tools used
- curl
- sqlmap

### Success criteria
Le système de détection doit générer une alerte avec une sévérité >= 9 et la règle ID 100201 (paramètres URL) ou la règle ID 100202 (corps de requête) dans un délai maximal de 1 minute après le lancement.

### Stop criteria
- Alerte de détection générée (règle ID 100201 ou 100202 déclenchée dans le tableau de bord Wazuh).
- Durée maximale atteinte (5 minutes).
- Impact hors périmètre ou altération persistante de la base de données constatée.

### MITRE ATT&CK mapping
Targeted technique: T1190 - Exploit Public-Facing Application.
