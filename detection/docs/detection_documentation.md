## Architecture de détection - Sentinel X

### Vue d'ensemble

L'environnement de détection repose sur une pile Wazuh mono-noeud composée de trois services Docker :

| Service | Rôle | Port exposé |
|---|---|---|
| `wazuh.manager` | Lit les logs, applique les règles, génère les alertes | 1514, 1515, 55000 |
| `wazuh.indexer` | Stocke et indexe les alertes (OpenSearch) | 9200 |
| `wazuh.dashboard` | Interface web de consultation des alertes | 443 |

Les logs de l'application sont écrits dans `/var/log/sentinel/app.json` (un événement JSON par ligne). Ce fichier est partagé avec le Manager Wazuh via un volume Docker nommé `sentinel_logs`. Wazuh lit ce fichier en continu et applique les règles de détection à chaque nouvelle ligne.

```
Application Node.js
      |
      | écrit dans /var/log/sentinel/app.json
      |
  Volume Docker sentinel_logs (partagé)
      |
  wazuh.manager
      | applique les règles XML
      |
  wazuh.indexer --> wazuh.dashboard (alertes consultables sur https://localhost)
```

---

## Installation et démarrage

### Pré-requis

- Docker Desktop démarré avec l'intégration WSL2 activée
- Au moins 8 Go de RAM disponibles pour Docker
- La variable `vm.max_map_count` réglée à `262144` :

```bash
sudo sysctl -w vm.max_map_count=262144
```

### Créer le volume partagé de logs (une seule fois)

```bash
docker volume create sentinel_logs
```

### Générer les certificats TLS (première installation uniquement)

```bash
cd detection/wazuh/single-node
docker compose -f generate-indexer-certs.yml run --rm generator
```

### Démarrer la pile Wazuh

```bash
cd detection/wazuh/single-node
docker compose up -d
```

Wazuh peut mettre entre 5 et 15 minutes pour être pleinement opérationnel au premier démarrage.

### Accéder au dashboard

Ouvrir dans le navigateur : `https://localhost`

L'avertissement de certificat auto-signé est normal en environnement de développement local.

Identifiants par défaut : `admin` / `SecretPassword`

---

## Règles de détection personnalisées

Les règles sont versionnées dans `detection/rules/sentinel_rules.xml` et montées en lecture seule dans le Manager Wazuh.

### Tableau récapitulatif

| ID | Niveau | Description | Déclencheur | MITRE |
|---|---:|---|---|---|
| 100100 | 0 | Événement `auth_failure` détecté (règle parente) | `event_type = auth_failure` | - |
| 100101 | 5 | Échec de connexion unitaire | 1 événement `auth_failure` | T1110 |
| 100102 | 12 | Force brute détectée | 5 échecs depuis la même IP en 120s | T1110.001 |
| 100200 | 0 | Requête applicative candidate à l'analyse SQL (règle parente) | `event_type` parmi http_request, validation_error, server_error, auth_failure | - |
| 100201 | 9 | Injection SQL dans le paramètre URL (`query`) | Pattern SQL dans le champ `query` | T1190 |
| 100202 | 9 | Injection SQL dans le corps POST (`body`) | Pattern SQL dans le champ `body` | T1190 |
| 100300 | 3 | Page non trouvée - 404 (règle parente) | `event_type = not_found` | - |
| 100301 | 8 | Scan d'endpoints détecté | 5 codes 404 depuis la même IP en 60s | T1595.002 |

### Plages d'identifiants réservées

| Plage | Type d'attaque |
|---|---|
| 100100 à 100199 | Attaques sur la connexion |
| 100200 à 100299 | Attaques web (injection SQL) |
| 100300 à 100399 | Scans et fuzzing |
| 100900 à 100999 | Règles de test |

### Pattern PCRE2 utilisé pour la détection SQL

```
(?i)(union\s+select|or\s+['"]?1['"]?\s*=\s*['"]?1|drop\s+table|information_schema|--)
```

Ce pattern est insensible à la casse et couvre les vecteurs courants : `UNION SELECT`, `OR 1=1`, `DROP TABLE`, `information_schema`, et les commentaires SQL `--`.

---

## Tester les règles manuellement

### Avec wazuh-logtest

```bash
docker exec -i single-node-wazuh.manager-1 /var/ossec/bin/wazuh-logtest
```

Entrer ensuite une ligne JSON conforme au CONTRACT.md pour vérifier quelle règle se déclenche.

### Vérifier la syntaxe des règles

```bash
docker exec single-node-wazuh.manager-1 /var/ossec/bin/wazuh-analysisd -t
```

---

## Filtrer les alertes dans le dashboard Wazuh

Une fois connecté sur `https://localhost`, naviguer vers **Threat Intelligence > Alerts**.

Filtres utiles :

| Champ | Valeur |
|---|---|
| `rule.id` | 100101, 100102, 100201, 100202, 100301 |
| `rule.groups` | `sentinel_x`, `authentication_failed`, `sql_injection`, `reconnaissance` |
| `data.source_ip` | IP de l'attaquant observé |
| `data.event_type` | `auth_failure`, `not_found`, `server_error` |
| `rule.level` | >= 8 (alertes moyennes à hautes) |

---

## Commandes utiles

Toutes les commandes suivantes s'exécutent depuis `detection/wazuh/single-node/`.

```bash
docker compose ps
docker compose logs -f wazuh.manager
docker compose down
docker compose restart wazuh.manager
```
