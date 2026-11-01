#!/usr/bin/env bash
# Dry-run de la chaîne de détection Sentinel X. À lancer depuis la racine du dépôt.
# Prérequis : stack lancée (voir detection/docs/dry_run.md, section Préparation).
set -u
APP_URL="${APP_URL:-http://localhost:8080}"
FAKE_IP="203.0.113.42"
APP_DC="docker compose -f app/docker-compose.yml"
WZ_DC="docker compose -f detection/wazuh/single-node/docker-compose.yml"

login_fail() {
  curl -s -o /dev/null -w "%{http_code}\n" -X POST "$APP_URL/login" \
    -H "X-Forwarded-For: $FAKE_IP" -d "username=admin&password=wrong-$RANDOM"
}

echo "== 1. App joignable ?"; curl -s -o /dev/null -w "GET /login -> %{http_code}\n" "$APP_URL/login"
echo "== 2. 1 echec de connexion (attendu : 401)"; login_fail
sleep 2
echo "== 3. Derniere ligne auth_failure ecrite par l'app (password doit etre ***)"
$APP_DC exec -T supportdesk grep auth_failure /var/log/sentinel/app.json | tail -n 1
echo "== 4. Meme ligne vue cote Wazuh (volume partage)"
$WZ_DC exec -T wazuh.manager grep auth_failure /var/log/sentinel/app.json | tail -n 1
echo "== 5. 6 echecs supplementaires (seuil force brute : 5 en 2 min)"
for i in $(seq 1 6); do login_fail; done
sleep 5
echo "== 6. Alertes Wazuh (regles 100101 et 100102)"
$WZ_DC exec -T wazuh.manager sh -c \
 "grep -E '\"id\":\"1001(01|02)\"' /var/ossec/logs/alerts/alerts.json | tail -n 2"
echo "== Termine : verifier aussi le dashboard Wazuh (niveau, regle, source_ip) et faire des captures."
