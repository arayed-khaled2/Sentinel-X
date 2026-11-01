# Tests

## Tests fonctionnels (Jest + Supertest)

### Lancer

```bash
cd app
npm install
npm test
```

Les tests envoient des requêtes à l'application **sans démarrer de serveur**. Chaque fichier utilise une base SQLite en mémoire (`DB_PATH=:memory:`) et un fichier de logs temporaire : `supportdesk.db` et les vrais logs ne sont jamais modifiés.

### Contenu

| Fichier | Ce qui est testé | Tests |
|---|---|---|
| `tests/functional/auth.test.js` | Connexion réussie / ratée, email inconnu, pages protégées sans session, déconnexion | 13 |
| `tests/functional/tickets.test.js` | Liste, filtres, tri, détail, 404, export, recherche, commentaire, accès admin, erreur 500 | 13 |
| `tests/functional/pages.test.js` | Profil (lecture / modification), base de connaissances, 404 | 8 |
| `tests/functional/logs.test.js` | Conformité au contrat : 12 champs, timestamp UTC, JSON plat, tous les `event_type`, masquage des mots de passe, `X-Forwarded-For`, troncature, `/metrics` non loggé | 16 |
| `tests/functional/metrics.test.js` | Format Prometheus, types des métriques, compteurs, `route` en modèle, `unmatched`, tentatives de connexion, histogramme | 10 |
| **Total** | | **60** |

### Taux de couverture

Mesuré par Jest sur `app.js`, `middleware/` et `routes/` :

| Mesure | Couverture |
|---|---|
| Lignes | **97,59 %** (243 / 249) |
| Instructions | 96,71 % (265 / 274) |
| Fonctions | 97,05 % (33 / 34) |
| Branches | 89,76 % (114 / 127) |

Rapport détaillé : `app/coverage/index.html` (généré par `npm test`, non versionné).

Lignes non couvertes, et pourquoi :
- `app.js` (démarrage du serveur) : les tests utilisent l'app sans ouvrir de port.
- `routes/admin.js` (téléchargement réussi d'une URL) : nécessiterait un accès réseau externe pendant les tests.
- `middleware/logger.js` ligne 72 : cas d'une URL mal encodée, très rare.

### Constat fait pendant les tests

`GET /kb` renvoie une redirection 301 vers `/kb/`, car `express.static` trouve le dossier `public/kb` avant la route. Sans impact pour un navigateur, qui suit la redirection.

## Tests non fonctionnels

Script `tests/nonfunctional_tests.py` (performance, sécurité, disponibilité) :

```bash
pip install requests
python3 tests/nonfunctional_tests.py --url http://localhost:8080
```

| Catégorie | Test | Seuil |
|---|---|---|
| Disponibilité | `/login` répond 200 | — |
| Disponibilité | `/metrics` exploitable par Prometheus | — |
| Performance | p95 de `/login` | ≤ 500 ms |
| Performance | p95 de `/metrics` | ≤ 300 ms |
| Sécurité | Mot de passe absent de la réponse HTTP | — |
| Sécurité | Cookie de session en `HttpOnly` | — |
| Sécurité | `/tickets` inaccessible sans session | — |