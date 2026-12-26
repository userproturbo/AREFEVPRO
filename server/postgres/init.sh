#!/bin/sh
set -eu
# Run only when the official image initializes a fresh named volume. Passwords are read from the environment, never command arguments.
psql --set=ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
\getenv app_password APP_DB_PASSWORD
\getenv migration_password MIGRATION_DB_PASSWORD
CREATE ROLE arefevpro_migrator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD :'migration_password';
CREATE ROLE arefevpro_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD :'app_password';
ALTER DATABASE arefevpro OWNER TO arefevpro_migrator;
REVOKE ALL ON DATABASE arefevpro FROM PUBLIC;
GRANT CONNECT ON DATABASE arefevpro TO arefevpro_app;
ALTER SCHEMA public OWNER TO arefevpro_migrator;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO arefevpro_app;
SQL
