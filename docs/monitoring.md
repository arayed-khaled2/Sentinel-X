# Monitoring : Prometheus et Grafana

```
app (:8080/metrics) ──► Prometheus (:9090, lecture toutes les 15 s) ──► Grafana (:3001)
```

## Lancer

L'app doit tourner (voir `docs/app.md`), puis :

```bash
cd monitoring
docker compose up -d
```

| Outil | Adresse | Identifiants |
|---|---|---|
| Prometheus | http://localhost:9090 | — |
| Grafana | http://localhost:3001 | `admin` / `admin` (ou `GRAFANA_ADMIN_PASSWORD`) |

Grafana utilise le port 3001 sur le PC, car le 3000 est pris par l'app en mode local.

## Fichiers

| Fichier | Rôle |
|---|---|
| `monitoring/docker-compose.yml` | Lance Prometheus et Grafana |
| `monitoring/prometheus/prometheus.yml` | Cible `host.docker.internal:8080`, lecture toutes les 15 s |
| `monitoring/grafana/provisioning/datasources/datasource.yml` | Déclare Prometheus comme source de données |
| `monitoring/grafana/provisioning/dashboards/dashboards.yml` | Charge les dashboards du dossier `dashboards/` |
| `monitoring/grafana/dashboards/sentinel.json` | Le dashboard « Sentinel X Dashboards » |

Le dashboard est **provisionné** : il réapparaît automatiquement à chaque démarrage, même sur un Grafana neuf.

## Métriques exposées

| Métrique | Type | Labels | Ce qu'elle compte |
|---|---|---|---|
| `sentinel_http_requests_total` | counter | `method`, `route`, `status` | Requêtes reçues |
| `sentinel_http_request_duration_seconds` | histogram | `method`, `route` | Temps de réponse (buckets de 5 ms à 5 s) |
| `sentinel_auth_attempts_total` | counter | `result` | Connexions réussies / ratées |

Choix techniques :
- **`prom-client`** (librairie officielle) : le format Prometheus est strict et un format invalide est rejeté sans erreur visible. La librairie garantit un format correct.
- **`route` = modèle de route** (`/tickets/:id`), et `unmatched` pour les 404 : un scan de milliers d'URLs ne crée pas des milliers de séries.
- **Pas d'IP ni d'utilisateur en label**, pour la même raison (cardinalité). Ces détails sont dans les logs, pas dans les métriques.
- **Métriques par défaut de Node désactivées** : elles produisaient des avertissements `promtool` (nommage `_total` sur des jauges).
- Validation : `curl -s http://localhost:8080/metrics | docker run --rm -i --entrypoint promtool prom/prometheus check metrics` → aucune sortie = format valide.

## Le dashboard

| Panneau | Requête PromQL | Ce qu'on voit pendant une attaque |
|---|---|---|
| Requêtes par seconde | `sum(rate(sentinel_http_requests_total[1m]))` | Pic de trafic (brute force, scan) |
| Requêtes par route | `sum by (route) (rate(sentinel_http_requests_total[1m]))` | `unmatched` explose pendant un scan |
| Erreurs | `sum by (status) (rate(sentinel_http_requests_total{status=~"4..\|5.."}[1m]))` | Les 404 montent pendant un scan, les 500 pendant une injection SQL |
| Logins ratés par minute | `sum(increase(sentinel_auth_attempts_total{result="failure"}[1m]))` | Brute force |
| Temps de réponse (p95) | `histogram_quantile(0.95, sum by (le) (rate(sentinel_http_request_duration_seconds_bucket[5m])))` | Ralentissement sous charge |

Rafraîchissement conseillé : 10 s, sur une période de 15 minutes.

## Vérifier que tout marche

```bash
curl -s http://localhost:9090/api/v1/targets | grep -o '"health":"[a-z]*"'   # attendu : "up"
curl -s "http://localhost:9090/api/v1/query?query=sentinel_http_requests_total"
```

## Problèmes fréquents

| Symptôme | Cause | Solution |
|---|---|---|
| Panneaux à 0 | Pas de trafic dans la dernière minute (`rate`) | Lancer `scripts/traffic_realistic.py` |
| « No data » alors que Prometheus a les données | Grafana affiche une ancienne requête | Bouton Refresh, ou rafraîchissement auto |
| Cible `down` | L'app ne tourne pas sur le port 8080 | Lancer l'app avec Docker |
| Dashboard perdu après `docker compose down` | Modifié dans Grafana sans export | Ré-exporter en JSON dans `grafana/dashboards/sentinel.json` |