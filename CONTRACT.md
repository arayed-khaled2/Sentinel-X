# CONTRACT.md — Sentinel X

Ce document regroupe les décisions prises ensemble par l'équipe.

## 1. L'équipe

| Rôle                            | Membre  | En résumé                                      |
|---------------------------------|---------|------------------------------------------------|
| Dev / Observabilité             | Khaled  | L'app écrit des logs et donne des statistiques |
| Blue team / Détection           | Ethan   | Wazuh lit les logs et déclenche des alertes    |
| Red team / Tests & Intégration  | Amed    | Attaque l'app et assemble le projet            |

---

## 2. Les programmes du projet

Chaque programme tourne dans son propre conteneur Docker.

| Nom               | À quoi il sert                                  | Adresse depuis notre PC | Port dans le conteneur |
|-------------------|-------------------------------------------------|-------------------------|------------------------|
| `app`             | L'application web qu'on surveille (SupportDesk) | http://localhost:8080   | 3000                   |
| `prometheus`      | Récupère les statistiques de l'app              | http://localhost:9090   | 9090                   |
| `grafana`         | Affiche ces statistiques en graphiques          | http://localhost:3001   | 3000                   |
| `wazuh.manager`   | Lit les logs et déclenche les alertes           | —                       | 1514, 1515, 55000      |
| `wazuh.indexer`   | Stocke les alertes                              | —                       | 9200                   |
| `wazuh.dashboard` | Site web pour voir les alertes                  | https://localhost       | 5601 (443 sur le PC)   |

### 2.1 Les ports de l'app

L'app écoute sur le port **3000 dans son conteneur**. Docker la rend accessible sur le port **8080 du PC** (`8080:3000` dans `app/docker-compose.yml`).

| Comment on lance l'app                          | Adresse à utiliser       |
|-------------------------------------------------|--------------------------|
| Avec Docker (méthode officielle)                | `http://localhost:8080`  |
| Avec `npm start` (développement uniquement)     | `http://localhost:3000`  |
| Depuis un autre conteneur (compose final)       | `http://app:3000`        |

Tous les outils de l'équipe (Prometheus, script de trafic, attaques, dry-run, tests non fonctionnels) utilisent le port **8080**.

### 2.2 Règles

- Les 3 programmes Wazuh utilisent la même version : **4.14.9**.
- Les logs de l'app sont partagés avec Wazuh grâce au volume Docker externe **`sentinel_logs`**, à créer une fois avec `docker volume create sentinel_logs`.
- Pour l'instant, chaque partie a son propre docker-compose (`app/`, `monitoring/`, `detection/wazuh/single-node/`). Dans le **docker-compose final** à la racine, tous les conteneurs seront sur le même réseau, appelé `sentinel_net`, et s'appelleront par leur **nom** (exemple : `http://app:3000`), jamais par une adresse IP.

---

## 3. Les réglages (fichier `.env`)

Les réglages et les mots de passe sont rangés dans un fichier `.env`.
Ce fichier n'est **jamais** envoyé sur Git. On envoie à la place un `.env.example` qui contient de fausses valeurs. Pour démarrer : `cp .env.example .env`.

| Réglage                  | Exemple                      | Rôle                                         |
|--------------------------|------------------------------|----------------------------------------------|
| `PORT`                   | `3000`                       | Port de l'application **dans** le conteneur  |
| `SESSION_SECRET`         | `changeme`                   | Secret qui protège les sessions de connexion |
| `LOG_FILE_PATH`          | `/var/log/sentinel/app.json` | Fichier où l'app écrit ses logs              |
| `GRAFANA_ADMIN_PASSWORD` | `changeme`                   | Mot de passe admin de Grafana                |
| `WAZUH_PASSWORD`         | `changeme`                   | Mot de passe de Wazuh                        |
| `DB_PATH`                | `:memory:`                   | Base de données (utilisé seulement par les tests) |

Valeur de `LOG_FILE_PATH` selon l'environnement :
- dans Docker : `/var/log/sentinel/app.json` (c'est ce fichier que lit Wazuh) ;
- avec `npm start` : `app/logs/app.json` (valeur par défaut si la variable n'est pas définie).

---

## 4. Les endpoints de l'application

| Méthode | Chemin                 | Connexion | Ce que ça fait                                   | Risque repéré  |
|---------|------------------------|-----------|--------------------------------------------------|----------------|
| GET     | `/`                    | non       | Redirige vers `/login`                           | —              |
| GET     | `/login`               | non       | Page de connexion                                | —              |
| POST    | `/login`               | non       | Vérifie email + mot de passe                     | Brute force    |
| GET     | `/logout`              | oui       | Déconnexion                                      | —              |
| GET     | `/dashboard`           | oui       | Statistiques des tickets                         | —              |
| GET     | `/tickets`             | oui       | Liste des tickets avec filtres                   | Injection SQL  |
| POST    | `/tickets/search`      | oui       | Recherche par mot-clé                            | Injection SQL  |
| GET     | `/tickets/:id`         | oui       | Détail d'un ticket                               | —              |
| GET     | `/tickets/:id/export`  | oui       | Télécharge un ticket en .txt                     | IDOR           |
| POST    | `/tickets/:id/comment` | oui       | Ajoute un commentaire                            | XSS possible   |
| GET     | `/profile`             | oui       | Voir son profil                                  | —              |
| POST    | `/profile`             | oui       | Modifier son profil                              | XSS possible   |
| GET     | `/kb/`                 | oui       | Liste des documents d'aide (`/kb` redirige en 301 vers `/kb/`) | — |
| GET     | `/kb/view?doc=`        | oui       | Affiche un document                              | Path traversal |
| GET     | `/admin`               | admin     | Liste des utilisateurs                           | —              |
| POST    | `/admin/fetch`         | admin     | Le serveur télécharge une URL                    | SSRF           |
| GET     | `/metrics`             | non       | Statistiques pour Prometheus                     | —              |

---

## 5. Les logs de l'application

Un log est une ligne que l'application écrit à chaque événement : une connexion, une erreur, une page demandée…
Wazuh lit ces lignes pour repérer les attaques. Elles doivent donc toutes avoir **le même format**.

Code : `app/middleware/logger.js`.

### 5.1 Règles d'écriture

- Une ligne = un événement, écrite au format JSON.
- Pas de JSON imbriqué : jamais d'objet `{ }` à l'intérieur d'un autre (compatible avec le décodeur JSON natif de Wazuh).
- Les logs sont écrits à la fois dans le terminal et dans le fichier `LOG_FILE_PATH`.
- **Jamais de mot de passe dans les logs** : les champs `password`, `token`, `secret` et `authorization` sont remplacés par `***`.
- `query` et `body` sont coupés à 1024 caractères maximum.
- Si un champ n'a pas de valeur, on écrit `null`. On ne supprime pas le champ.
- Ne sont pas loggés : les appels à `/metrics` (faits par Prometheus toutes les 15 secondes) et les fichiers statiques (CSS, JS).

### 5.2 Les champs d'un log

Chaque log contient **exactement** ces 12 champs.

| Champ         | Exemple                    | Ce que ça veut dire                              |
|---------------|----------------------------|--------------------------------------------------|
| `timestamp`   | `2026-10-26T14:32:11.423Z` | Date et heure de l'événement (ISO 8601, heure UTC) |
| `level`       | `WARN`                     | Gravité : `INFO`, `WARN` ou `ERROR`              |
| `event_type`  | `auth_failure`             | Ce qui s'est passé (voir la liste en 5.3)        |
| `source_ip`   | `203.0.113.42`             | IP du client (voir 5.5)                          |
| `peer_ip`     | `172.28.0.1`               | IP vue par l'app (souvent celle de Docker)       |
| `user`        | `admin`                    | Utilisateur connecté, email tenté au login, ou `null` |
| `method`      | `POST`                     | Type de requête : `GET`, `POST`…                 |
| `endpoint`    | `/login`                   | Page demandée (sans ce qui suit le `?`)          |
| `status_code` | `302`                      | Code de réponse renvoyé (200, 302, 404…)         |
| `query`       | `doc=../../app.js`         | Ce qui suit le `?` dans l'URL, décodé en clair   |
| `body`        | `{"email":"admin@supportdesk.local","password":"***"}` | Données envoyées par le client, en texte |
| `message`     | `Invalid credentials`      | Phrase lisible par un humain (vrai message d'erreur pour `server_error`) |

**Côté Wazuh :** les champs apparaissent sous `data.*` dans les alertes (exemple : `data.event_type`). Le décodeur JSON de Wazuh renomme le champ `user` en `dstuser`.

### 5.3 Liste des `event_type`

On utilise **uniquement** les noms de ce tableau, écrits exactement comme ici.
Si on a besoin d'un nouveau nom, on l'ajoute d'abord dans ce tableau.

| `event_type`       | Quand l'utiliser                                           | `level` |
|--------------------|------------------------------------------------------------|---------|
| `app_start`        | L'application démarre                                      | INFO    |
| `http_request`     | Une requête normale                                        | INFO    |
| `auth_success`     | Connexion réussie                                          | INFO    |
| `auth_failure`     | Mauvais identifiant ou mot de passe                        | WARN    |
| `access_denied`    | Accès interdit (403), ou page protégée sans être connecté  | WARN    |
| `not_found`        | Page introuvable (code 404)                                | INFO    |
| `validation_error` | Données envoyées invalides (code 400)                      | WARN    |
| `server_error`     | Erreur de l'application (code 500)                         | ERROR   |

**Attention :** un login raté ne renvoie pas un code 401 mais une redirection (**302**) vers `/login?error=1`, comme un login réussi qui redirige vers `/dashboard`. On distingue les deux grâce à la page vers laquelle la redirection envoie (header `Location`). Les règles Wazuh se basent donc sur `event_type`, jamais sur `status_code`.

### 5.4 Exemple de log

```json
{"timestamp":"2026-10-26T14:32:11.423Z","level":"WARN","event_type":"auth_failure","source_ip":"203.0.113.42","peer_ip":"172.28.0.1","user":"admin@supportdesk.local","method":"POST","endpoint":"/login","status_code":302,"query":null,"body":"{\"email\":\"admin@supportdesk.local\",\"password\":\"***\"}","message":"Invalid credentials"}
```

### 5.5 Le problème de l'IP avec Docker

À cause de Docker, l'app voit souvent la même IP pour tout le monde (celle de la passerelle Docker).
Pour régler ça, on remplit deux champs :
- `peer_ip` : l'IP que l'app voit réellement.
- `source_ip` : la vraie IP du client, lue dans l'en-tête HTTP `X-Forwarded-For` quand il est présent (`trust proxy` activé dans `app.js`). Sinon, on recopie `peer_ip`.

Les scripts d'attaque et de test envoient `X-Forwarded-For` pour simuler plusieurs clients.
Limite connue : un attaquant peut écrire ce qu'il veut dans `X-Forwarded-For` pour cacher sa vraie IP.

### 5.6 Comment Wazuh reçoit les logs

```
app ──écrit──► /var/log/sentinel/app.json ──volume sentinel_logs──► wazuh.manager (lecture seule)
```

Dans la config du manager (`detection/wazuh/single-node/config/wazuh_cluster/wazuh_manager.conf`) :

```xml
<localfile>
  <log_format>json</log_format>
  <location>/var/log/sentinel/app.json</location>
</localfile>
```

---

## 6. Les statistiques (`/metrics`)

L'application affiche des compteurs sur la page `/metrics`, au format texte Prometheus.
Prometheus vient les lire toutes les 15 secondes, puis Grafana les transforme en graphiques.

Code : `app/middleware/metrics.js`.

| Statistique                              | Type      | Labels                         | Ce qu'elle compte                       |
|------------------------------------------|-----------|--------------------------------|-----------------------------------------|
| `sentinel_http_requests_total`           | counter   | `method`, `route`, `status`    | Nombre total de requêtes reçues         |
| `sentinel_http_request_duration_seconds` | histogram | `method`, `route`              | Temps de réponse (de 5 ms à 5 s)        |
| `sentinel_auth_attempts_total`           | counter   | `result` (`success`/`failure`) | Nombre de connexions réussies ou ratées |

Règles :
- On utilise la librairie officielle `prom-client`. On n'écrit pas le format à la main.
- Le label `route` contient le **modèle** de la route (`/tickets/:id`) et pas le chemin exact (`/tickets/42`). Les pages qui n'existent pas sont regroupées sous `unmatched`. Sinon, un scan de milliers d'URLs créerait des milliers de compteurs.
- On ne met jamais d'IP ni de nom d'utilisateur dans les statistiques, pour la même raison. Ces détails sont dans les logs.
- Les métriques techniques par défaut de Node sont désactivées (elles provoquaient des avertissements `promtool`).
- Le format est vérifié avec `promtool check metrics` : aucune erreur, aucun avertissement.

### 6.1 Prometheus et Grafana

- Config de Prometheus : `monitoring/prometheus/prometheus.yml`, lecture toutes les 15 secondes.
- Cible de Prometheus : `host.docker.internal:8080` (app lancée avec Docker). Dans le docker-compose final, elle deviendra `app:3000`.
- Le dashboard Grafana est enregistré dans `monitoring/grafana/dashboards/sentinel.json`. Il est chargé automatiquement au démarrage de Grafana, dans le dossier « Sentinel X ».

---

## 7. Les règles de détection (Wazuh)

Les règles sont dans `detection/rules/sentinel_rules.xml`, montées en lecture seule dans le manager Wazuh. Chaque règle a un numéro. Pour éviter que deux règles aient le même, on réserve une plage par type d'attaque :

| Numéros          | Type d'attaque                    |
|------------------|-----------------------------------|
| 100100 à 100199  | Attaques sur la connexion         |
| 100200 à 100299  | Attaques web (injection SQL…)     |
| 100300 à 100399  | Scans (recherche de pages)        |
| 100900 à 100999  | Règles de test                    |

Wazuh note la gravité d'une alerte de 0 à 15. Voici ce que ces notes veulent dire pour nous :

| Note   | Gravité   | Exemple                                   |
|--------|-----------|-------------------------------------------|
| 0      | Aucune    | Règle « parente », sert juste de filtre   |
| 3      | Info      | Événement normal                          |
| 5 à 7  | Basse     | Un seul mot de passe raté                 |
| 8 à 10 | Moyenne   | Tentative d'injection SQL, scan           |
| 11+    | Haute     | Beaucoup de mots de passe ratés d'affilée |

### 7.1 Règles actuelles

| ID     | Niveau | Ce qu'elle détecte                                        | MITRE     |
|--------|--------|-----------------------------------------------------------|-----------|
| 100100 | 0      | Événement `auth_failure` (règle parente)                  | —         |
| 100101 | 5      | Un échec de connexion                                     | T1110     |
| 100102 | 12     | Force brute : 5 échecs depuis la même `source_ip` en 120 s | T1110.001 |
| 100200 | 0      | Requête à analyser pour l'injection (règle parente)       | —         |
| 100201 | 9      | Injection SQL dans `query`                                | T1190     |
| 100202 | 9      | Injection SQL dans `body`                                 | T1190     |
| 100300 | 3      | Page introuvable (404)                                    | —         |
| 100301 | 8      | Scan : 5 pages 404 depuis la même `source_ip` en 60 s      | T1595.002 |

---

## 8. Tests

| Type            | Où                              | Comment lancer                                             |
|-----------------|---------------------------------|------------------------------------------------------------|
| Fonctionnels    | `tests/functional/` (Jest)      | `cd app && npm test` (affiche le taux de couverture)       |
| Non fonctionnels | `tests/nonfunctional_tests.py` | `python3 tests/nonfunctional_tests.py --url http://localhost:8080` |
| Trafic réaliste | `scripts/traffic_realistic.py`  | `python3 scripts/traffic_realistic.py --url http://localhost:8080 --duration 300 --rate 2` |

Le script de trafic réaliste sert de référence pour mesurer le taux de faux positifs : il ne doit plus être modifié une fois la mesure lancée.

---

## 9. Organisation du dépôt Git

```
.
├── CONTRACT.md            ← ce document
├── README.md              ← présentation et démarrage rapide
├── .env.example           ← modèle des réglages
├── docker-compose.yml     ← compose final avec tout le projet (Step 3, à venir)
├── app/                   ← application instrumentée (logs + /metrics)
├── monitoring/            ← Prometheus et Grafana
├── detection/
│   ├── rules/             ← règles Wazuh (XML)
│   ├── wazuh/             ← déploiement Wazuh
│   ├── attack-plans/      ← un plan par scénario
│   ├── runbooks/          ← un runbook par scénario
│   ├── training-logs/     ← logs d'entraînement
│   └── docs/              ← doc de détection, dry-run
├── tests/                 ← tests fonctionnels et non fonctionnels
├── scripts/               ← trafic réaliste, dry-run
└── docs/                  ← doc de l'app, du monitoring et des tests
```

Règles Git :
- On ne travaille jamais directement sur `main`. On crée une branche, par exemple `feat/logs`.
- Pour ajouter son travail à `main`, on ouvre une Pull Request qu'un autre membre relit.
- Messages de commit : `type(partie): message`, par exemple `feat(app): add JSON logger`.
- Types utilisés : `feat` (fonctionnalité), `fix` (correction), `docs` (documentation), `test` (tests), `chore` (organisation).

---

## 10. Validation

Chaque membre a relu ce contrat et est d'accord avec son contenu.

| Membre | Rôle                           | Date       | Validé |
|--------|--------------------------------|------------|--------|
| Khaled | Dev / Observabilité            | 2026-11-01 | Oui    |
| Ethan  | Blue team / Détection          | 2026-11-01 | Oui    |
| Amed   | Red team / Tests & Intégration | 2026-11-01 | Oui    |