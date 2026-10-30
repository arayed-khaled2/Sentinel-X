## Runbook - Injection SQL

### 1. Commandes jouées

Injection dans un paramètre URL :

```bash
curl -s "http://localhost:8080/products?id=1%20UNION%20SELECT%20null,username,password%20FROM%20users--" > /dev/null
```

Injection dans le corps d'une requête POST :

```bash
curl -s -X POST http://localhost:8080/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin'"'"' OR '"'"'1'"'"'='"'"'1","password":"anything"}' > /dev/null
```

### 2. Logs observés

Chaque requête génère une ligne JSON dans `/var/log/sentinel/app.json`. Pour l'injection GET, le champ `query` contient le payload SQL brut. Pour l'injection POST, le champ `body` contient le payload (le mot de passe reste masqué par `***`).

### 3. Alerte reçue

| Champ | Valeur |
|---|---|
| Règle ID | 100201 (query) / 100202 (body) |
| Sévérité | 9 |
| Description | Sentinel X : tentative d'injection SQL détectée depuis <source_ip> |
| MITRE | T1190 - Exploit Public-Facing Application |
| Délai de détection | Immédiat (premier événement suffisant) |

### 4. Résultat

| Étape | Résultat |
|---|---|
| Logs générés | OK |
| Règle 100201 déclenchée (query) | OK |
| Règle 100202 déclenchée (body) | OK |
| Alerte visible dans le dashboard Wazuh | A compléter |

### 5. Modifications éventuelles de la règle ou du seuil

Aucune modification nécessaire. Le pattern PCRE2 couvre les payloads courants (`UNION SELECT`, `OR 1=1`, `DROP TABLE`, `information_schema`, `--`). Des faux positifs sur des requêtes légitimes contenant `--` pourraient apparaître selon l'application. A surveiller.
