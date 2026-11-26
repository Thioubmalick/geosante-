-- Extensions nécessaires (les migrations Alembic les recréent aussi par sécurité)
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
-- Base séparée pour les tests d'intégration
CREATE DATABASE geosante_test;
\connect geosante_test
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
