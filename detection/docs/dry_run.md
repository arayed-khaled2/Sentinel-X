# Dry-run de la chaîne de détection : Sentinel X

**Objectif :** vérifier, avant toute attaque, qu'un événement de l'application traverse toute la chaîne :

```
App (log JSON) → /var/log/sentinel/app.json → volume sentinel_logs → Wazuh (décodeur JSON) → règle custom → alerte → dashboard
```

**Date :** 2026-11-01  **Exécuté par :** ........  **Version Wazuh :** 4.14.9

## 1. Préparation (une seule fois)

Depuis la racine du dépôt :

```bash
# Volume partagé app -> Wazuh
docker volume create sentinel_logs

# Certificats Wazuh (si le dossier detection/wazuh/single-node/config/wazuh_indexer_ssl_certs n'existe pas)
cd detection/wazuh/single-node
docker compose -f generate-indexer-certs.yml run --rm generator
cd ../../..

# Lancer l'app, puis Wazuh (attendre 5 à 15 min), puis le monitoring
docker compose -f app/docker-compose.yml up -d --build
docker compose -f detection/wazuh/single-node/docker-compose.yml up -d
docker compose -f monitoring/docker-compose.yml up -d
```

Accès : app http://localhost:8080 · Prometheus http://localhost:9090 · Grafana http://localhost:3001 · Wazuh dashboard https://localhost (port 443).

Changements faits pour ce dry-run :
- `app/docker-compose.yml` : volume `sentinel_logs` monté sur `/var/log/sentinel`, `LOG_FILE_PATH` défini, port `8080:3000` (conforme au contrat et aux attack plans).
- `monitoring/prometheus/prometheus.yml` : cible `host.docker.internal:8080`.

## 2. Test à blanc des règles avec `wazuh-logtest`

```bash
docker compose -f detection/wazuh/single-node/docker-compose.yml exec wazuh.manager /var/ossec/bin/wazuh-logtest
```

Coller cette ligne (échec de connexion, format du CONTRACT.md) :

```json
{"timestamp":"2026-10-26T14:32:11.423Z","level":"WARN","event_type":"auth_failure","source_ip":"203.0.113.42","peer_ip":"172.28.0.1","user":"admin","method":"POST","endpoint":"/login","status_code":401,"query":null,"body":"{\"username\":\"admin\",\"password\":\"***\"}","message":"Mot de passe incorrect"}
```

Attendu : phase 2 → décodeur `json`, champ `event_type: auth_failure` ; phase 3 → règle **100101**, niveau **5**.

## 3. Test réel de bout en bout

```bash
./scripts/dry_run.sh
```

Résultat du script : voir section 4. Le script envoie 1 puis 6 échecs de connexion (avec `X-Forwarded-For: 203.0.113.42`), affiche le log côté app et côté Wazuh, puis les alertes 100101 / 100102.

## 4. Résultats

| # | Question du sujet | Attendu | Observé | OK ? |
|---|-------------------|---------|---------|------|
| 1 | Le log de l'app est-il reçu par Wazuh ? | La ligne `auth_failure` est visible dans le conteneur Wazuh | La même ligne (timestamp 12:22:50.914Z) est lue dans `/var/log/sentinel/app.json` côté app et côté Wazuh (volume partagé) | ☑ |
| 2 | `event_type` visible dans les champs décodés ? | `event_type: auth_failure` | Décodeur `json`, `data.event_type = auth_failure`, `source_ip`, `endpoint`, `method` présents ; mot de passe masqué (`***`) | ☑ |
| 3 | Une règle custom se déclenche-t-elle ? | 100101 (niveau 5) | Règle 100101, niveau 5, MITRE T1110, `firedtimes: 4` | ☑ |
| 4 | Alerte avec bonne sévérité et bonne source ? | 100102 niveau 12 après 5 échecs en 2 min, `source_ip` = 203.0.113.42 | Règle 100102, niveau 12, MITRE T1110.001, `source_ip` = 203.0.113.42 (4 logs précédents rattachés dans `previous_output`) | ☑ (alertes lues dans `alerts.json` ; capture du dashboard à joindre) |
| 5 | Un autre membre peut-il reproduire ? | Oui | Oui : sections 1 à 3 + `./scripts/dry_run.sh` | ☑ |

Captures d'écran à joindre : alerte 100102 dans le dashboard Wazuh (niveau + `source_ip`), et sortie de `wazuh-logtest`.

## 5. Problèmes rencontrés et corrections

| Problème | Cause | Correction / décision |
|----------|-------|------------------------|
| Logs de l'app non visibles par Wazuh (avant correction) | Le volume `sentinel_logs` n'était pas monté dans l'app | Volume externe `sentinel_logs` monté sur `/var/log/sentinel` + `LOG_FILE_PATH` |
| Ports différents du contrat | L'app écoutait sur 3000 | Mapping `8080:3000` ; Prometheus pointe sur `host.docker.internal:8080` |
| Le champ `user` est `null` dans les alertes 100101 | Sur un échec de connexion, l'app n'est pas authentifiée et ne renseigne pas `user`. Le décodeur JSON de Wazuh renomme `user` en `dstuser` (d'où `$(dstuser)` dans les règles) | À améliorer : logger le nom tenté dans `user` pour `auth_failure` (le nom tenté est aujourd'hui seulement dans `body`) |
| Code HTTP 302 au lieu de 401 sur un échec de connexion | L'app redirige vers `/login` | Les règles se basent sur `event_type`, pas sur `status_code` : sans impact. Contrat à ajuster (exemple 4.4) |

## 6. Conclusion

Dry-run : ☑ réussi. La chaîne App → Wazuh → règles 100101 / 100102 fonctionne de bout en bout. Prochaine étape : attaques selon `detection/attack-plans/`.
