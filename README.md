## Présentation

Ce projet a pour objectif de démontrer un environnement de sécurité informatique pédagogique centré sur la supervision, la détection et la réponse aux menaces sur une application web de gestion de tickets interne.

Le socle fonctionnel est une application nommée SupportDesk, volontairement exposée à plusieurs vulnérabilités pédagogiques, afin de simuler un contexte réel où les logs, les métriques et les alertes doivent permettre d'identifier rapidement des activités suspectes.

Le projet regroupe :

- une application web de support technique,
- des logs JSON structurés pour l'observabilité,
- des métriques Prometheus pour le monitoring,
- une stack Grafana pour la visualisation,
- des règles Wazuh pour la détection d'attaques,
- des scénarios de trafic et de tests de validation.

## Objectif du projet

Le but est de reproduire un environnement où :

- une application web est surveillée en continu,
- les accès, erreurs et comportements suspects sont consignés dans des logs,
- les performances et les évènements sont exposés dans des métriques,
- des règles de détection identifient des attaques comme le brute force, les injections SQL, les scans de pages ou les manipulations de requêtes.

L'approche est à la fois pédagogique et réaliste, avec un usage orienté sécurité opérationnelle et SIEM.

## Architecture

Le dépôt est organisé autour de trois grands blocs :

- l'application applicative,
- la supervision avec Prometheus et Grafana,
- la détection avec Wazuh.

### 1. Application SupportDesk

L'application est située dans le dossier app. Elle propose un système de connexion, un tableau de bord, une gestion des tickets, une base de données SQLite, une page de connaissances et une interface d'administration.

Elle est conçue pour servir de terrain d'entraînement aux attaques et aux détections.

### 2. Monitoring

Le dossier monitoring contient :

- Prometheus pour la collecte des métriques,
- Grafana pour la visualisation,
- un dashboard préconfiguré pour surveiller les requêtes et les erreurs.

### 3. Détection

Le dossier detection contient :

- une configuration Wazuh,
- les règles XML de détection,
- la documentation associée,
- les runbooks et jeux de logs de formation.

## Prérequis

Avant de lancer le projet, vérifie que les éléments suivants sont présents :

- Docker
- Docker Compose
- Node.js 20 ou plus pour le mode local
- Python 3 pour les scripts de test et de trafic

## Démarrage rapide

### 1. Créer le volume partagé pour les logs

```bash
docker volume create sentinel_logs
```

### 2. Lancer l'application

```bash
docker compose -f app/docker-compose.yml up -d --build
```

L'application est ensuite accessible sur :

- http://localhost:8080

Le port interne de l'application dans le conteneur est 3000.

### 3. Lancer le monitoring

```bash
cd monitoring
docker compose up -d
```

Accès disponibles :

- Prometheus : http://localhost:9090
- Grafana : http://localhost:3001

### 4. Lancer Wazuh

```bash
cd detection/wazuh/single-node
docker compose up -d
```

Le dashboard Wazuh est accessible via HTTPS sur :

- https://localhost

## Mode développement local

Si vous souhaitez démarrer l'application sans Docker :

```bash
cd app
npm install
npm start
```

L'application est alors accessible sur :

- http://localhost:3000

## Comptes de démonstration

L'application embarque des comptes de test pour simuler des usages réels :

| Email | Mot de passe | Rôle |
|---|---|---|
| admin@supportdesk.local | Admin_123 | admin |
| helpdesk@supportdesk.local | Help_123 | admin |
| jdupont@supportdesk.local | User_123 | user |

## Fonctionnalités principales

- authentification avec gestion de session,
- tableau de bord de suivi des tickets,
- liste et recherche des tickets,
- détail des tickets et commentaires,
- gestion de profil utilisateur,
- base de connaissances internes,
- accès administrateur pour la gestion des données,
- instrumentation de logs JSON,
- métriques Prometheus,
- règles de détection Wazuh.

## Types de menaces démontrées

Le projet est conçu pour illustrer plusieurs catégories d'attaque, notamment :

- brute force sur la page de connexion,
- injection SQL dans la recherche des tickets,
- scans de pages et recherche de ressources non protégées,
- tentative d'exposition de fichiers ou d'accès non autorisé,
- manipulation de paramètres utilisateur,
- usages suspects de l'interface d'administration.

## Tests et vérification

Le dépôt contient des tests non fonctionnels pour valider la disponibilité, la performance et la sécurité de base.

### Tests Python non fonctionnels

```bash
python tests/nonfunctional_tests.py --url http://localhost:8080
```

### Tests Node

```bash
cd app
npm test
```

## Script de trafic réaliste

Un script permet de produire un trafic cohérent afin de tester les tableaux de bord et les alertes :

```bash
python scripts/traffic_realistic.py
```

Le fichier scripts/traffic_realistic.md documente le comportement attendu et les cas couverts.

## Structure du projet

```text
.
├── app/
│   ├── database/
│   ├── middleware/
│   ├── public/
│   ├── routes/
│   ├── views/
│   ├── app.js
│   ├── Dockerfile
│   ├── docker-compose.yml
│   └── package.json
├── detection/
│   ├── attack-plans/
│   ├── docs/
│   ├── rules/
│   ├── runbooks/
│   ├── training-logs/
│   └── wazuh/
├── docs/
├── monitoring/
├── scripts/
├── tests/
├── CONTRACT.md
├── README.md
└── ...
```

## Documentations complémentaires

Le dépôt contient plusieurs fichiers de référence utiles :

- CONTRACT.md : description du contrat fonctionnel et technique du projet,
- docs/app.md : documentation de l'application,
- docs/monitoring.md : détails sur Prometheus et Grafana,
- detection/docs/detection_documentation.md : documentation sur la détection,
- detection/docs/dry_run.md : documentation sur les tests et la validation.

## Points clés de sécurité

Le projet met en évidence plusieurs notions importantes :

- journalisation structurée et exploitable par un SIEM,
- protection des mots de passe et des sessions,
- séparation de l'observabilité et des données sensibles,
- identification de comportements anormaux à partir des logs,
- réponse à la menace via règles et dashboards.

## Conclusion

Sentinel X est un projet de laboratoire de sécurité orienté démonstration, observabilité et détection. Il permet de simuler un environnement applicatif réel, d'observer les événements, d'analyser la charge de travail et de mener des détections adaptées à des attaques courantes sur des applications web.

Il est particulièrement adapté à un usage pédagogique pour illustrer les liens entre :

- développement applicatif,
- sécurité des applications,
- monitoring,
- détection intrusion,
- response et analyse des incidents.
