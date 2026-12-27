#!/bin/sh
set -eu

psql -X -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres <<'SQL'
\getenv app_password GAMEWIKI_DB_PASSWORD
CREATE ROLE gamewiki LOGIN PASSWORD :'app_password';
CREATE DATABASE gamewiki OWNER gamewiki;
SQL