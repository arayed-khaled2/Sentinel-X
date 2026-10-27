# Training Logs — Sentinel X

Ce dossier contient des jeux de faux logs applicatifs au format JSON (une ligne par événement / NDJSON), strictement conformes aux spécifications de `CONTRACT.md`.

## Fichiers disponibles

| Fichier | Scénario & Contenu | Événements / Cible | Règle visée |
|---|---|---|---|
| `auth_logs.json` | Authentifications normales et attaques | 1 `auth_success`, 1 `auth_failure` isolé, puis 6 `auth_failure` consécutifs depuis l'IP `198.51.100.25` en 20s (force brute) | `100101` (échec simple) & `100102` (brute-force) |
| `sqli_logs.json` | Injections SQL | Requêtes normales vs injections SQL dans l'URL (`query`: `OR 1=1`, `UNION SELECT`) et dans le corps POST (`body`: bypass login, union select) | `100201` (détection SQLi) |
| `scan_logs.json` | Scan de répertoires / fuzzing web | 10 requêtes `not_found` (HTTP 404) consécutives depuis l'IP `198.51.100.99` sur des endpoints sensibles (`/.env`, `/admin`, `/.git`, `/wp-login.php`, backups, etc.) | `100301` (détection de scan) |
| `sample_combined.json` | Flux complet d'évaluation | Séquence chronologique mixant démarrage applicatif (`app_start`), trafic légitime (`http_request`, `auth_success`) et les 3 vecteurs d'attaque | Test de chaîne complet et simulation |

## Format d'un log

Chaque événement respecte le schéma :
```json
{
  "timestamp": "2026-10-27T10:00:00.100Z",
  "level": "INFO",
  "event_type": "auth_success",
  "source_ip": "203.0.113.10",
  "peer_ip": "172.28.0.1",
  "user": "alice",
  "method": "POST",
  "endpoint": "/login",
  "status_code": 200,
  "query": null,
  "body": "{\"username\":\"alice\",\"password\":\"***\"}",
  "message": "Connexion réussie"
}
```
