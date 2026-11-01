## Runbook - Scan Web et Fuzzing

### 1. Commandes jouées

```bash
./scripts/attack_web_scan.sh
```

Fuzzing manuel de 10 chemins sensibles (`/.env`, `/admin-panel`, `/.git/config`, `/wp-login.php`, `/backup.sql`, `/config.json`, `/phpmyadmin`, `/dump.sql`, `/actuator/health`, `/api/swagger`) depuis la même IP source, sans authentification.

### 2. Logs observés

Chaque requête génère une ligne JSON avec `event_type: not_found`, `status_code: 404`, même `source_ip` (198.51.100.77) pour toutes les requêtes du scan.

### 3. Alerte reçue

| Champ | Valeur |
|---|---|
| Règle ID | 100300 (404 unitaire) |
| Sévérité | 3 |
| Règle ID | 100301 (seuil atteint) |
| Sévérité | 8 |
| Description | Sentinel X : scan d'endpoints détecté depuis 198.51.100.77 (5 pages 404 en 60s) |
| MITRE | T1595.002 - Vulnerability Scanning |
| Délai de détection | < 1 min (déclenché au 5ème 404) |

### 4. Résultat

| Étape | Résultat |
|---|---|
| Logs générés | OK |
| Règle 100300 déclenchée (404 unitaire) | OK |
| Règle 100301 déclenchée (seuil atteint) | OK |
| Alerte visible dans le dashboard Wazuh | A confirmer par capture d'écran |

### 5. Modifications éventuelles de la règle ou du seuil

Aucune modification nécessaire pour l'instant. A surveiller : une SPA avec beaucoup de routes dynamiques pourrait générer des 404 légitimes en rafale (faux positifs). Si observé lors de la mesure du taux de faux positifs (step 3), relever `frequency` à 10 ou réduire `timeframe` à 30s.
