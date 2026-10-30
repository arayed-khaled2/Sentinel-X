## Runbook - Force brute d'authentification

### 1. Commande jouée

```bash
for i in $(seq 1 10); do
  curl -s -X POST http://localhost:8080/login \
    -H "Content-Type: application/json" \
    -d '{"username":"admin","password":"wrongpassword'$i'"}' > /dev/null
  sleep 1
done
```

### 2. Logs observés

Chaque tentative génère une ligne JSON avec `event_type: auth_failure` dans `/var/log/sentinel/app.json`. Les champs `source_ip`, `user` et `status_code: 401` sont présents. Le champ `password` est masqué par `***`.

### 3. Alerte reçue

| Champ | Valeur |
|---|---|
| Règle ID | 100102 |
| Sévérité | 12 |
| Description | Sentinel X : force brute détectée depuis <source_ip> (5 échecs en 2 min) |
| MITRE | T1110.001 - Password Guessing |
| Délai de détection | Moins de 2 minutes |

La règle 100101 (sévérité 5) se déclenche à chaque échec unitaire. La règle 100102 se déclenche au 5ème échec depuis la même IP.

### 4. Résultat

| Étape | Résultat |
|---|---|
| Logs générés | OK |
| Règle 100101 déclenchée | OK |
| Règle 100102 déclenchée | OK |
| Alerte visible dans le dashboard Wazuh | A compléter |

### 5. Modifications éventuelles de la règle ou du seuil

Aucune modification nécessaire. La valeur `frequency="5"` et `timeframe="120"` correspond au comportement attendu selon le CONTRACT.md.
