# GéoSanté Sénégal

Application web pour trouver les pharmacies, hôpitaux, cliniques et centres médicaux au Sénégal, à partir des données OpenStreetMap.

Ce qu'on peut faire :

- voir tous les établissements sur une carte, avec une carte de densité
- se localiser et afficher les établissements dans un rayon de 1, 3, 5 ou 10 km, ou les 5 plus proches
- choisir sa ville à la main si on refuse la géolocalisation
- chercher un établissement par nom, ville ou commune (`thies` trouve Thiès, `mbour` trouve M'bour)
- consulter les statistiques par région, département et commune
- repérer les secteurs où peu d'établissements sont recensés (grille hexagonale)

## Stack

- Backend : Python, FastAPI, SQLAlchemy, GeoAlchemy2, Alembic
- Base : PostgreSQL 17 + PostGIS
- Frontend : React, TypeScript, Vite, Tailwind, Leaflet, Recharts
- Données : API Overpass (OpenStreetMap)

## Lancer avec Docker

```bash
cp .env.example .env              # mettre un mot de passe
docker compose up -d --build
docker compose run --rm sync      # première collecte OSM, environ 2 minutes
```

Le site est sur http://localhost:8080 et la doc de l'API sur http://localhost:8080/docs.

L'image de la base est construite à partir de `postgres:17` avec le paquet PostGIS de Debian, parce que `postgis/postgis` ne tourne pas sur les Mac M1/M2.

## Développement

```bash
docker compose up -d db

cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt
cp .env.example .env
.venv/bin/alembic upgrade head
.venv/bin/python -m app.scripts.sync_osm all
.venv/bin/uvicorn app.main:app --reload

cd frontend
npm install
npm run dev                       # http://localhost:5173
```

## Données

Le script `sync_osm` récupère les limites administratives (régions, départements, communes) et les établissements de santé via Overpass :

```bash
python -m app.scripts.sync_osm all
python -m app.scripts.sync_osm facilities --zone Thiès
python -m app.scripts.sync_osm facilities --list-zones
python -m app.scripts.sync_osm all --no-cache
```

Avec Docker : `docker compose run --rm sync facilities --zone Kaolack`.

Quelques points sur la collecte :

- un établissement est identifié par son type et son id OSM, donc pas de doublon quand on relance
- ceux qui disparaissent d'OSM sont désactivés, pas supprimés
- si Overpass renvoie beaucoup moins de résultats que prévu, rien n'est désactivé
- les réponses sont gardées en cache 24 h
- la commune et le département sont retrouvés par jointure spatiale (`ST_Covers`), car `addr:city` est rarement rempli au Sénégal
- beaucoup de postes de santé sont tagués `amenity=doctors`, ils apparaissent comme « Centre médical »

Pour mettre à jour chaque semaine, un cron suffit :

```cron
0 3 * * 1  cd /chemin/geosante && docker compose run --rm sync
```

## API

| Route | Description |
|---|---|
| `GET /api/facilities` | liste paginée, filtres `type`, `city`, `commune`, `region`, `lat`/`lon`/`radius_km` |
| `GET /api/facilities/search?q=` | recherche par nom, ville, commune |
| `GET /api/facilities/nearby` | établissements dans un rayon, triés par distance |
| `GET /api/facilities/nearest` | les plus proches (5 par défaut) |
| `GET /api/facilities/statistics` | statistiques |
| `GET /api/facilities/{id}` | fiche d'un établissement |
| `GET /api/zones` | régions, départements, communes |
| `GET /api/analysis/coverage` | grille hexagonale sur une zone |
| `GET /api/analysis/communes` | établissements par commune |
| `GET /api/analysis/density` | points pour la carte de densité |

Les distances sont calculées par PostGIS (`ST_DWithin`, `ST_Distance`, opérateur `<->` pour les plus proches).

## Tests

```bash
cd backend && .venv/bin/pytest
cd frontend && npm test
```

Les tests d'intégration tournent sur une vraie base PostGIS (`geosante_test`, créée par Docker).

## Mise en ligne

Il faut un HTTPS devant le port 8080 (Caddy, Traefik ou Nginx), sinon le navigateur bloque la géolocalisation.

## Licence des données

Données © contributeurs OpenStreetMap, licence [ODbL](https://www.openstreetmap.org/copyright).
