# Application SupportDesk : documentation

SupportDesk est l'application de tickets d'assistance de la PME. Elle est **volontairement vulnérable** (usage pédagogique) et a été instrumentée pour être observable : logs JSON + endpoint `/metrics`.

## Lancer l'application

### Avec Docker (méthode normale)

```bash
docker volume create sentinel_logs          # une seule fois
docker compose -f app/docker-compose.yml up -d --build
```

→ http://localhost:8080 (port 3000 à l'intérieur du conteneur)

### En local, pour développer

```bash
cd app
npm install
npm start
```

→ http://localhost:3000. Dans ce mode, Prometheus ne voit pas l'app, car il cherche le port 8080.

## Réglages

| Variable | Défaut | Rôle |
|---|---|---|
| `PORT` | `3000` | Port d'écoute dans le conteneur |
| `SESSION_SECRET` | `dev-secret` | Secret des sessions |
| `LOG_FILE_PATH` | `app/logs/app.json` (local) / `/var/log/sentinel/app.json` (Docker) | Fichier des logs JSON |
| `DB_PATH` | `app/supportdesk.db` | Base SQLite (`:memory:` pour les tests) |

## Comptes de test

| Email | Mot de passe | Rôle |
|---|---|---|
| `admin@supportdesk.local` | `Admin_123` | admin |
| `helpdesk@supportdesk.local` | `Help_123` | admin |
| `jdupont@supportdesk.local` | `User_123` | user |

## Endpoints

| Méthode | Chemin | Connexion | Rôle | Risque repéré |
|---|---|---|---|---|
| GET | `/` | non | Redirige vers `/login` | — |
| GET | `/login` | non | Formulaire de connexion | — |
| POST | `/login` | non | Vérifie email + mot de passe | Brute force |
| GET | `/logout` | oui | Déconnexion | — |
| GET | `/dashboard` | oui | Statistiques des tickets | — |
| GET | `/tickets` | oui | Liste + filtres `status`, `priority`, `sort`, `dir`, `view` | Injection SQL |
| POST | `/tickets/search` | oui | Recherche par mot-clé | Injection SQL |
| GET | `/tickets/:id` | oui | Détail d'un ticket | — |
| GET | `/tickets/:id/export` | oui | Export .txt | IDOR |
| POST | `/tickets/:id/comment` | oui | Ajout de commentaire | XSS possible |
| GET / POST | `/profile` | oui | Voir / modifier son profil | XSS possible |
| GET | `/kb/` | oui | Liste des documents (`/kb` redirige en 301 vers `/kb/`) | — |
| GET | `/kb/view?doc=` | oui | Affiche un document | Path traversal |
| GET | `/admin` | admin | Liste des utilisateurs | — |
| POST | `/admin/fetch` | admin | Le serveur télécharge une URL | SSRF |
| GET | `/metrics` | non | Métriques Prometheus | — |

## Instrumentation

### Logs JSON (`app/middleware/logger.js`)

- Une ligne JSON par requête, écrite dans le terminal et dans `LOG_FILE_PATH`.
- Format et liste des `event_type` : voir `CONTRACT.md`.
- Le middleware écoute l'événement `finish` de la réponse : il connaît alors le code HTTP final.
- **Login raté** : l'app renvoie 302 dans les deux cas (réussi ou raté). On regarde donc le header `Location` : `/login?error=1` → `auth_failure`, `/dashboard` → `auth_success`.
- **IP** : `trust proxy` est activé, donc `source_ip` lit `X-Forwarded-For`. `peer_ip` garde l'IP réelle de la connexion.
- **Sécurité** : `password`, `token`, `secret`, `authorization` sont remplacés par `***`, et `query` / `body` sont coupés à 1024 caractères.
- Les appels à `/metrics` et aux fichiers statiques ne sont pas loggés (déclarés avant le middleware).
- Le gestionnaire d'erreurs garde le vrai message d'erreur dans le log `server_error`.

### Métriques (`app/middleware/metrics.js`)

Librairie officielle `prom-client`. Les trois métriques sont décrites dans `CONTRACT.md` et dans `docs/monitoring.md`.

## Fichiers modifiés par rapport à l'app d'origine

| Fichier | Modification |
|---|---|
| `app.js` | Branche le logger et les métriques ; `app_start` au démarrage ; export de l'app pour les tests |
| `middleware/logger.js` | Écrit (le squelette d'origine était vide) |
| `middleware/metrics.js` | Créé |
| `database/db.js` | Chemin de la base réglable avec `DB_PATH` |
| `package.json` | `prom-client`, `jest`, `supertest`, script `npm test` |