## Runbook - Scan Web et Fuzzing

### 1. Commandes jouées

Simulation manuelle avec curl :

```bash
for endpoint in /.env /admin /.git/config /wp-login.php /backup.sql /config.json /phpmyadmin /dump.sql /actuator/health /api/swagger; do
  curl -s -o /dev/null -w "%{http_code} $endpoint\n" http://localhost:8080$endpoint
  sleep 0.5
done
```

Simulation avec ffuf :

```bash
ffuf -u http://localhost:8080/FUZZ -w /usr/share/wordlists/dirb/common.txt -mc 404 -t 1 -p 0.5
```

### 2. Logs observés

Chaque requête vers un endpoint inexistant génère une ligne JSON avec `event_type: not_found` et `status_code: 404` dans `/var/log/sentinel/app.json`. La `source_ip` est identique pour toutes les requêtes du scan.

### 3. Alerte reçue

| Champ | Valeur |
|---|---|
| Règle ID | 100301 |
| Sévérité | 8 |
| Description | Sentinel X : scan d'endpoints détecté depuis <source_ip> (5 pages 404 en 60s) |
| MITRE | T1595.002 - Vulnerability Scanning |
| Délai de détection | Moins de 1 minute (dès le 5ème code 404) |

### 4. Résultat

| Étape | Résultat |
|---|---|
| Logs générés | OK |
| Règle 100300 déclenchée (404 unitaire) | OK |
| Règle 100301 déclenchée (seuil atteint) | OK |
| Alerte visible dans le dashboard Wazuh | A compléter |

### 5. Modifications éventuelles de la règle ou du seuil

Si des faux positifs apparaissent sur du trafic légitime (ex : SPA avec beaucoup de routes dynamiques non trouvées), le seuil `frequency="5"` pourra être relevé à `10` ou le `timeframe` réduit à `30` secondes pour affiner la détection.
