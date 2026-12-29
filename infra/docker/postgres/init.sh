#!/bin/sh
# Creates one database and one owner role per service, so neither service can
# read the other's tables. Idempotent: it bootstraps the local container and,
# as a one-off ECS task, the RDS instance.
#
# Each password comes from <NAME> or, if unset, from the file in <NAME>_FILE.

# Runs in a subshell so `set -eu` does not leak if the entrypoint sources us.
main() (
  set -eu

  read_secret() {
    eval "value=\${$1:-}"
    if [ -n "$value" ]; then
      printf '%s' "$value"
    else
      eval "cat \"\${$1_FILE}\""
    fi
  }

  create_service_db() {
    psql --set=ON_ERROR_STOP=1 \
      --username="${PGUSER:-${POSTGRES_USER:-postgres}}" \
      --dbname="${PGDATABASE:-postgres}" \
      --set=role="$1" --set=database="$2" --set=password="$3" <<'SQL'
SELECT format('CREATE ROLE %I LOGIN', :'role')
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = :'role') \gexec
ALTER ROLE :"role" PASSWORD :'password';
GRANT :"role" TO CURRENT_USER;
SELECT format('CREATE DATABASE %I OWNER %I', :'database', :'role')
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = :'database') \gexec
REVOKE ALL ON DATABASE :"database" FROM PUBLIC;
SQL
  }

  create_service_db taskflow_api taskflow "$(read_secret API_DB_PASSWORD)"
  create_service_db taskflow_worker analytics "$(read_secret WORKER_DB_PASSWORD)"
)

main
