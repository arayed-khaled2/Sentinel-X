# CONTRACT.md : Sentinel X

Ce document regroupe les décisions prises ensemble par l'équipe.

## 1. L'équipe

| Rôle                            | Membre  | En résumé                                      |
|---------------------------------|---------|------------------------------------------------|
| Dev / Observabilité             | Khaled  | L'app écrit des logs et donne des statistiques |
| Blue team / Détection           | Ethan   | Wazuh lit les logs et déclenche des alertes    |
| Red team / Tests & Intégration  | Amed    | Attaque l'app et assemble le projet            |

---

## 2. Les programmes du projet

Le projet est composé de 6 programmes. Chacun tourne dans son propre conteneur Docker.

| Nom               | À quoi il sert                                 | Adresse depuis notre PC   |
|-------------------|------------------------------------------------|---------------------------|
| `app`             | L'application web qu'on surveille              | http://localhost:8080     |
| `prometheus`      | Récupère les statistiques de l'app             | http://localhost:9090     |
| `grafana`         | Affiche ces statistiques en graphiques         | http://localhost:3000     |
| `wazuh.manager`   | Lit les logs et déclenche les alertes          | —                         |
| `wazuh.indexer`   | Stocke les alertes                             | —                         |
| `wazuh.dashboard` | Site web pour voir les alertes                 | https://localhost:8443    |

Règles :
- Tous les conteneurs sont sur le même réseau Docker, appelé `sentinel_net`.
- Entre eux, les conteneurs s'appellent par leur **nom** (exemple : `http://app:8080`), jamais par une adresse IP.
- Les 3 programmes Wazuh doivent avoir la même version : `<à compléter>`.

---

## 3. Les réglages (fichier `.env`)

Les réglages et les mots de passe sont rangés dans un fichier `.env`.
Ce fichier n'est **jamais** envoyé sur Git. On envoie à la place un `.env.example` qui contient de fausses valeurs.

| Réglage                  | Exemple                       | Rôle                                  |
|--------------------------|-------------------------------|---------------------------------------|
| `APP_PORT`               | `8080`                        | Port de l'application                 |
| `LOG_FILE_PATH`          | `/var/log/sentinel/app.json`  | Fichier où l'app écrit ses logs       |
| `GRAFANA_ADMIN_PASSWORD` | `changeme`                    | Mot de passe de Grafana               |
| `WAZUH_PASSWORD`         | `changeme`                    | Mot de passe de Wazuh                 |

---

## 4. Les logs de l'application

Un log est une ligne que l'application écrit à chaque événement : une connexion, une erreur, une page demandée…
Wazuh lit ces lignes pour repérer les attaques. Elles doivent donc toutes avoir **le même format**.

### 4.1 Règles d'écriture

- Une ligne = un événement, écrite au format JSON.
- Pas de JSON imbriqué : jamais d'objet `{ }` à l'intérieur d'un autre.
- Les logs sont écrits dans le fichier `/var/log/sentinel/app.json`.
- **Jamais de mot de passe dans les logs.** On le remplace par `***`.
- Si un champ n'a pas de valeur, on écrit `null`. On ne supprime pas le champ.

### 4.2 Les champs d'un log

| Champ         | Exemple                    | Ce que ça veut dire                              |
|---------------|----------------------------|--------------------------------------------------|
| `timestamp`   | `2026-10-26T14:32:11.423Z` | Date et heure de l'événement (heure UTC)         |
| `level`       | `WARN`                     | Gravité : `INFO`, `WARN` ou `ERROR`              |
| `event_type`  | `auth_failure`             | Ce qui s'est passé (voir la liste en 4.3)        |
| `source_ip`   | `203.0.113.42`             | IP de la personne qui a fait la requête          |
| `peer_ip`     | `172.28.0.1`               | IP vue par l'app (souvent celle de Docker)       |
| `user`        | `admin`                    | Nom de l'utilisateur, ou `null`                  |
| `method`      | `POST`                     | Type de requête : `GET`, `POST`…                 |
| `endpoint`    | `/login`                   | Page demandée                                    |
| `status_code` | `401`                      | Code de réponse renvoyé (200, 401, 404…)         |
| `query`       | `id=1`                     | Paramètres après le `?` dans l'URL               |
| `body`        | `{"username":"admin","password":"***"}` | Données envoyées par le client      |
| `message`     | `Mot de passe incorrect`   | Phrase lisible par un humain                     |

### 4.3 Liste des `event_type`

On utilise **uniquement** les noms de ce tableau, écrits exactement comme ici.
Si on a besoin d'un nouveau nom, on l'ajoute d'abord dans ce tableau.

| `event_type`       | Quand l'utiliser                         | `level` |
|--------------------|------------------------------------------|---------|
| `app_start`        | L'application démarre                    | INFO    |
| `http_request`     | Une requête normale                      | INFO    |
| `auth_success`     | Connexion réussie                        | INFO    |
| `auth_failure`     | Mauvais identifiant ou mot de passe      | WARN    |
| `access_denied`    | Accès interdit (codes 401 / 403)         | WARN    |
| `not_found`        | Page introuvable (code 404)              | INFO    |
| `validation_error` | Données envoyées invalides (code 400)    | WARN    |
| `server_error`     | Erreur de l'application (code 500)       | ERROR   |

### 4.4 Exemple de log

```json
{"timestamp":"2026-10-26T14:32:11.423Z","level":"WARN","event_type":"auth_failure","source_ip":"203.0.113.42","peer_ip":"172.28.0.1","user":"admin","method":"POST","endpoint":"/login","status_code":401,"query":null,"body":"{\"username\":\"admin\",\"password\":\"***\"}","message":"Mot de passe incorrect"}
```

### 4.5 Le problème de l'IP avec Docker

À cause de Docker, l'app voit toujours la même IP (`172.28.0.1`), même quand les requêtes viennent de personnes différentes.
Pour régler ça, on remplit deux champs :
- `peer_ip` : l'IP que l'app voit réellement.
- `source_ip` : la vraie IP du client, lue dans l'en-tête HTTP `X-Forwarded-For` quand il est présent. Sinon, on recopie `peer_ip`.

### 4.6 Comment Wazuh reçoit les logs

L'application écrit dans le fichier de logs. Ce fichier est partagé avec Wazuh grâce à un volume Docker, et Wazuh le lit en continu.

---

## 5. Les statistiques (`/metrics`)

L'application affiche des compteurs sur la page `/metrics`.
Prometheus vient les lire toutes les 15 secondes, puis Grafana les transforme en graphiques.

| Statistique                              | Ce qu'elle compte                        |
|------------------------------------------|------------------------------------------|
| `sentinel_http_requests_total`           | Nombre total de requêtes reçues          |
| `sentinel_http_request_duration_seconds` | Temps de réponse des requêtes            |
| `sentinel_auth_attempts_total`           | Nombre de connexions réussies ou ratées  |

Règles :
- On utilise une librairie Prometheus officielle. On n'écrit pas le format à la main.
- On ne met jamais d'IP ni de nom d'utilisateur dans les statistiques, sinon il y aurait beaucoup trop de compteurs différents.
- On vérifie le format avec la commande `promtool check metrics`.

---

## 6. Les règles de détection (Wazuh)

Chaque règle Wazuh a un numéro. Pour éviter que deux règles aient le même, on réserve une plage de numéros par type d'attaque :

| Numéros          | Type d'attaque                    |
|------------------|-----------------------------------|
| 100100 à 100199  | Attaques sur la connexion         |
| 100200 à 100299  | Attaques web (injection SQL…)     |
| 100300 à 100399  | Scans (recherche de pages)        |
| 100900 à 100999  | Règles de test                    |

Wazuh note la gravité d'une alerte de 0 à 15. Voici ce que ces notes veulent dire pour nous :

| Note   | Gravité   | Exemple                               |
|--------|-----------|---------------------------------------|
| 3      | Info      | Événement normal                      |
| 5 à 7  | Basse     | Un seul mot de passe raté             |
| 8 à 10 | Moyenne   | Tentative d'injection SQL             |
| 11+    | Haute     | Beaucoup de mots de passe ratés d'affilée |

---

## 7. Organisation du dépôt Git

```
.
├── CONTRACT.md          ← ce document
├── README.md            ← comment lancer le projet
├── docker-compose.yml   ← lance tous les programmes
├── .env.example
├── app/                 ← code de l'application
├── monitoring/          ← Prometheus et Grafana
├── detection/           ← règles Wazuh, attack plans, runbooks
├── tests/               ← tests
├── scripts/             ← script de trafic
└── docs/                ← documentation et rapports
```

Règles Git :
- On ne travaille jamais directement sur `main`. On crée une branche, par exemple `feat/logs`.
- Pour ajouter son travail à `main`, on ouvre une Pull Request qu'un autre membre relit.

---