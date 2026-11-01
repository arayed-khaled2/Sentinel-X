## Runbook - Force brute d'authentification

### 1. Commande jouée

```bash
./scripts/dry_run.sh
```
(1 échec, puis 6 échecs supplémentaires depuis la même IP 203.0.113.42, via `POST /login` avec `email`/`password`)

### 2. Logs observés

Chaque tentative génère une ligne JSON avec `event_type: auth_failure` dans `/var/log/sentinel/app.json`. Champs présents : `source_ip`, `status_code: 302` (redirection `/login?error=1`, pas 401), `user: null` (l'app ne loggue pas le login tenté sur un échec). Le mot de passe est masqué par `***`.

### 3. Alerte reçue

| Champ | Valeur |
|---|---|
| Règle ID | 100102 |
| Sévérité | 12 |
| Description | Sentinel X : force brute détectée depuis 203.0.113.42 (5 échecs en 2 min) |
| MITRE | T1110.001 - Password Guessing |
| Délai de détection | < 1 min (observé : quelques secondes) |

La règle 100101 (sévérité 5) se déclenche à chaque échec unitaire (`firedtimes: 4` observé avant le seuil).

### 4. Résultat

| Étape | Résultat |
|---|---|
| Logs générés | OK |
| Règle 100101 déclenchée | OK |
| Règle 100102 déclenchée | OK |
| Alerte visible dans le dashboard Wazuh | A confirmer par capture d'écran |

### 5. Modifications éventuelles de la règle ou du seuil

Aucune modification nécessaire. `frequency="5"` / `timeframe="120"` correspond au comportement attendu.

Point à corriger dans le CONTRACT.md : un échec de connexion renvoie `302` (redirection), pas `401` comme indiqué dans l'exemple 4.4. Sans impact sur la détection (basée sur `event_type`), mais à aligner pour la documentation.
