# CONTRACT.md — Sentinel X

Ce document regroupe les décisions prises ensemble par l'équipe.
Si quelqu'un veut changer quelque chose ici, il doit d'abord demander l'accord des deux autres.

| Version | Date       | Changements                                                        |
|---------|------------|--------------------------------------------------------------------|
| 1.0     | 2026-10-26 | Version initiale                                                   |
| 1.1     | 2026-11-01 | Ports réels (app 3000, Grafana 3001), endpoints, métriques finales |

## 1. L'équipe

| Rôle                            | Membre  | En résumé                                      |
|---------------------------------|---------|------------------------------------------------|
| Dev / Observabilité             | Khaled  | L'app écrit des logs et donne des statistiques |
| Blue team / Détection           | Ethan   | Wazuh lit les logs et déclenche des alertes    |
| Red team / Tests & Intégration  | Amed    | Attaque l'app et assemble le projet            |

---

## 2. Les programmes du projet

Le projet est composé de plusieurs programmes. Chacun tourne dans son propre conteneur Docker, sauf l'app, qui peut aussi tourner directement avec `npm start` pendant le développement.

| Nom               | À quoi il sert                                 | Adresse depuis notre PC   |
|-------------------|------------------------------------------------|---------------------------|
| `app`             | L'application web qu'on surveille (SupportDesk)| http://localhost:3000     |
| `prometheus`      | Récupère les statistiques de l'app             | http://localhost:9090     |
| `grafana`         | Affiche ces statistiques en graphiques         | http://localhost:3001     |
| `wazuh.manager`   | Lit les logs et déclenche les alertes          | —                         |
| `wazuh.indexer`   | Stocke les alertes                             | —                         |
| `wazuh.dashboard` | Site web pour voir les alertes                 | https://localhost:8443    |

Règles :
- Grafana utilise le port 3000 **à l'intérieur** de son conteneur, mais le port **3001** sur notre PC, car l'app utilise déjà le 3000.
- Dans le docker-compose final, tous les conteneurs sont sur le même réseau Docker, appelé `sentinel_net`.
- Entre eux, les conteneurs s'appellent par leur **nom** (exemple : `http://app:3000`), jamais par une adresse IP.
- Les 3 programmes Wazuh doivent avoir la même version : `<à compléter>`.

---

## 3. Les réglages (fichier `.env`)

Les réglages et les mots de passe sont rangés dans un fichier `.env`.
Ce fichier n'est **jamais** envoyé sur Git. On envoie à la place un `.env.example` qui contient de fausses valeurs.

| Réglage                  | Exemple                      | Rôle                                         |
|--------------------------|------------------------------|----------------------------------------------|
| `PORT`                   | `3000`                       | Port de l'application                        |
| `SESSION_SECRET`         | `changeme`                   | Secret qui protège les sessions de connexion |
| `LOG_FILE_PATH`          | `./logs/app.json`            | Fichier où l'app écrit ses logs              |
| `GRAFANA_ADMIN_PASSWORD` | `admin`                      | Mot de passe de Grafana                      |
| `WAZUH_PASSWORD`         | `changeme`                   | Mot de passe de Wazuh                        |

Valeur de `LOG_FILE_PATH` selon l'environnement :
- en local (`npm start`) : `app/logs/app.json` (valeur par défaut si la variable n'est pas définie)
- dans Docker : `/var/log/sentinel/app.json`

---

## 4. Les endpoints de l'application

| Méthode | Chemin                 | Connexion | Ce que ça fait                         | Risque repéré        |
|---------|------------------------|-----------|----------------------------------------|----------------------|
| GET     | `/`                    | non       | Redirige vers `/login`                 | —                    |
| GET     | `/login`               | non       | Page de connexion                      | —                    |
| POST    | `/login`               | non       | Vérifie email + mot de passe           | Brute force          |
| GET     | `/logout`              | oui       | Déconnexion                            | —                    |
| GET     | `/dashboard`           | oui       | Statistiques des tickets               | —                    |
| GET     | `/tickets`             | oui       | Liste des tickets avec filtres         | Injection SQL        |
| POST    | `/tickets/search`      | oui       | Recherche par mot-clé                  | Injection SQL        |
| GET     | `/tickets/:id`         | oui       | Détail d'un ticket                     | —                    |
| GET     | `/tickets/:id/export`  | oui       | Télécharge un ticket en .txt           | IDOR                 |
| POST    | `/tickets/:id/comment` | oui       | Ajoute un commentaire                  | XSS possible         |
| GET     | `/profile`             | oui       | Voir son profil                        | —                    |
| POST    | `/profile`             | oui       | Modifier son profil                    | XSS possible         |
| GET     | `/kb`                  | oui       | Liste des documents d'aide             | —                    |
| GET     | `/kb/view?doc=`        | oui       | Affiche un document                    | Path traversal       |
| GET     | `/admin`               | admin     | Liste des utilisateurs                 | —                    |
| POST    | `/admin/fetch`         | admin     | Le serveur télécharge une URL          | SSRF                 |
| GET     | `/metrics`             | non       | Statistiques pour Prometheus           | —                    |

---

## 5. Les logs de l'application

Un log est une ligne que l'application écrit à chaque événement : une connexion, une erreur, une page demandée…
Wazuh lit ces lignes pour repérer les attaques. Elles doivent donc toutes avoir **le même format**.

### 5.1 Règles d'écriture

- Une ligne = un événement, écrite au format JSON.
- Pas de JSON imbriqué : jamais d'objet `{ }` à l'intérieur d'un autre.
- Les logs sont écrits à la fois dans le terminal et dans le fichier `LOG_FILE_PATH`.
- **Jamais de mot de passe dans les logs** : les champs `password`, `token`, `secret` et `authorization` sont remplacés par `***`.
- `query` et `body` sont coupés à 1024 caractères maximum.
- Si un champ n'a pas de valeur, on écrit `null`. On ne supprime pas le champ.
- Les appels à `/metrics` (faits par Prometheus toutes les 15 secondes) ne sont pas loggés.

### 5.2 Les champs d'un log

| Champ         | Exemple                    | Ce que ça veut dire                              |
|---------------|----------------------------|--------------------------------------------------|
| `timestamp`   | `2026-10-26T14:32:11.423Z` | Date et heure de l'événement (heure UTC)         |
| `level`       | `WARN`                     | Gravité : `INFO`, `WARN` ou `ERROR`              |
| `event_type`  | `auth_failure`             | Ce qui s'est passé (voir la liste en 5.3)        |
| `source_ip`   | `203.0.113.42`             | IP de la personne qui a fait la requête          |
| `peer_ip`     | `172.28.0.1`               | IP vue par l'app (souvent celle de Docker)       |
| `user`        | `admin`                    | Utilisateur connecté, email tenté, ou `null`     |
| `method`      | `POST`                     | Type de requête : `GET`, `POST`…                 |
| `endpoint`    | `/login`                   | Page demandée (sans ce qui suit le `?`)          |
| `status_code` | `302`                      | Code de réponse renvoyé (200, 302, 404…)         |
| `query`       | `doc=../../app.js`         | Ce qui suit le `?` dans l'URL, en clair          |
| `body`        | `{"email":"admin@supportdesk.local","password":"***"}` | Données envoyées par le client |
| `message`     | `Invalid credentials`      | Phrase lisible par un humain                     |

### 5.3 Liste des `event_type`

On utilise **uniquement** les noms de ce tableau, écrits exactement comme ici.
Si on a besoin d'un nouveau nom, on l'ajoute d'abord dans ce tableau.

| `event_type`       | Quand l'utiliser                                         | `level` |
|--------------------|----------------------------------------------------------|---------|
| `app_start`        | L'application démarre                                    | INFO    |
| `http_request`     | Une requête normale                                      | INFO    |
| `auth_success`     | Connexion réussie                                        | INFO    |
| `auth_failure`     | Mauvais identifiant ou mot de passe                      | WARN    |
| `access_denied`    | Accès interdit (403), ou page protégée sans être connecté | WARN    |
| `not_found`        | Page introuvable (code 404)                              | INFO    |
| `validation_error` | Données envoyées invalides (code 400)                    | WARN    |
| `server_error`     | Erreur de l'application (code 500)                       | ERROR   |

**Attention :** un login raté ne renvoie pas un code 401 mais une redirection (302) vers `/login?error=1`, comme un login réussi qui redirige vers `/dashboard`. On distingue les deux grâce à la page vers laquelle la redirection envoie.

### 5.4 Exemple de log

```json
{"timestamp":"2026-10-26T14:32:11.423Z","level":"WARN","event_type":"auth_failure","source_ip":"203.0.113.42","peer_ip":"172.28.0.1","user":"admin@supportdesk.local","method":"POST","endpoint":"/login","status_code":302,"query":null,"body":"{\"email\":\"admin@supportdesk.local\",\"password\":\"***\"}","message":"Invalid credentials"}
```

### 5.5 Le problème de l'IP avec Docker

À cause de Docker, l'app voit souvent la même IP pour tout le monde (celle de Docker).
Pour régler ça, on remplit deux champs :
- `peer_ip` : l'IP que l'app voit réellement.
- `source_ip` : la vraie IP du client, lue dans l'en-tête HTTP `X-Forwarded-For` quand il est présent. Sinon, on recopie `peer_ip`.

Limite connue : un attaquant peut écrire ce qu'il veut dans `X-Forwarded-For` pour cacher sa vraie IP.

### 5.6 Comment Wazuh reçoit les logs

L'application écrit dans le fichier de logs. Ce fichier est partagé avec Wazuh grâce à un volume Docker, et Wazuh le lit en continu.

---

## 6. Les statistiques (`/metrics`)

L'application affiche des compteurs sur la page `/metrics`, au format Prometheus.
Prometheus vient les lire toutes les 15 secondes, puis Grafana les transforme en graphiques.

| Statistique                              | Type      | Labels                       | Ce qu'elle compte                        |
|------------------------------------------|-----------|------------------------------|------------------------------------------|
| `sentinel_http_requests_total`           | counter   | `method`, `route`, `status`  | Nombre total de requêtes reçues          |
| `sentinel_http_request_duration_seconds` | histogram | `method`, `route`            | Temps de réponse des requêtes            |
| `sentinel_auth_attempts_total`           | counter   | `result` (`success`/`failure`) | Nombre de connexions réussies ou ratées |

Règles :
- On utilise la librairie officielle `prom-client`. On n'écrit pas le format à la main.
- Le label `route` contient le **modèle** de la route (`/tickets/:id`) et pas le chemin exact (`/tickets/42`). Les pages qui n'existent pas sont regroupées sous `unmatched`. Sinon, un scan de milliers d'URLs créerait des milliers de compteurs.
- On ne met jamais d'IP ni de nom d'utilisateur dans les statistiques, pour la même raison.
- Le format est vérifié avec `promtool check metrics` (aucune erreur, aucun avertissement).

### 6.1 Prometheus et Grafana

- Config de Prometheus : `monitoring/prometheus/prometheus.yml`, lecture toutes les 15 secondes.
- Cible de Prometheus : `host.docker.internal:3000` quand l'app tourne avec `npm start`, et `app:3000` dans le docker-compose final.
- Le dashboard Grafana est enregistré dans `monitoring/grafana/dashboards/sentinel.json`. Il est chargé automatiquement au démarrage de Grafana, dans le dossier « Sentinel X ».

---

## 7. Les règles de détection (Wazuh)

Chaque règle Wazuh a un numéro. Pour éviter que deux règles aient le même, on réserve une plage de numéros par type d'attaque :

| Numéros          | Type d'attaque                    |
|------------------|-----------------------------------|
| 100100 à 100199  | Attaques sur la connexion         |
| 100200 à 100299  | Attaques web (injection SQL…)     |
| 100300 à 100399  | Scans (recherche de pages)        |
| 100900 à 100999  | Règles de test                    |

Wazuh note la gravité d'une alerte de 0 à 15. Voici ce que ces notes veulent dire pour nous :

| Note   | Gravité   | Exemple                                   |
|--------|-----------|-------------------------------------------|
| 3      | Info      | Événement normal                          |
| 5 à 7  | Basse     | Un seul mot de passe raté                 |
| 8 à 10 | Moyenne   | Tentative d'injection SQL                 |
| 11+    | Haute     | Beaucoup de mots de passe ratés d'affilée |

---

## 8. Organisation du dépôt Git

```
.
├── CONTRACT.md          ← ce document
├── README.md            ← comment lancer le projet
├── docker-compose.yml   ← lance tous les programmes (version finale)
├── .env.example
├── app/                 ← code de l'application
├── monitoring/          ← Prometheus et Grafana (avec leur propre docker-compose)
├── detection/           ← règles Wazuh, attack plans, runbooks
├── tests/               ← tests
├── scripts/             ← script de trafic
└── docs/                ← documentation et rapports
```

Règles Git :
- On ne travaille jamais directement sur `main`. On crée une branche, par exemple `feat/logs`.
- Pour ajouter son travail à `main`, on ouvre une Pull Request qu'un autre membre relit.