# Wazuh — Détection Sentinel X

Cette configuration démarre une pile Wazuh mono-nœud :

- `wazuh.manager` analyse les logs et applique les règles ;
- `wazuh.indexer` stocke les alertes ;
- `wazuh.dashboard` affiche les alertes.

Les trois services utilisent Wazuh `4.14.9`.

## Pré-requis

- Docker et Docker Compose démarrés ;
- `vm.max_map_count` réglé à `262144` ;
- au moins 8 Go de RAM disponibles pour Docker.

## Démarrer Wazuh

```bash
cd detection/wazuh/single-node
docker compose -f generate-indexer-certs.yml run --rm generator
docker compose up -d
```

Les certificats générés dans
`single-node/config/wazuh_indexer_ssl_certs/` sont locaux et ignorés par Git.

## Accès

Ouvrir <https://localhost>. L'avertissement du navigateur est normal : les
certificats sont auto-signés pour le développement local.

Identifiants initiaux : `admin` / `SecretPassword`.
Ils doivent être remplacés par des secrets hors de Git avant la livraison.

## Commandes utiles

Exécuter ces commandes depuis `detection/wazuh/single-node/` :

```bash
docker compose ps        # voir les services
docker compose logs -f   # voir les logs
docker compose down      # arrêter sans supprimer les données
```
