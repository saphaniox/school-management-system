#!/bin/sh
set -eu

: "${RESTORE_FROM:?Set RESTORE_FROM to one completed backup directory}"
: "${RESTORE_DATABASE_URL:?Set RESTORE_DATABASE_URL to a restricted backup/restore role with BYPASSRLS}"
DATABASE_URL=$RESTORE_DATABASE_URL

case "$RESTORE_FROM" in
  /*) ;;
  *) echo "RESTORE_FROM must be an absolute path" >&2; exit 2 ;;
esac
[ -d "$RESTORE_FROM/databases" ] || { echo "Backup database directory is missing" >&2; exit 2; }
[ -f "$RESTORE_FROM/completed-at.txt" ] || { echo "Backup is incomplete" >&2; exit 2; }
[ -f "$RESTORE_FROM/databases/registry.dump" ] || { echo "Registry dump is missing" >&2; exit 2; }
(cd "$RESTORE_FROM" && sha256sum --check SHA256SUMS)
pg_restore --list "$RESTORE_FROM/databases/registry.dump" >/dev/null

if [ "${CONFIRM_RESTORE:-}" != YES ]; then
  echo "Backup verified: $RESTORE_FROM"
  echo "This is a dry run. Set CONFIRM_RESTORE=YES to overwrite registry and school database contents."
  exit 0
fi

database_url() {
  source_url=$1
  database=$2
  authority=${source_url%%\?*}
  base=${authority%/*}
  case "$source_url" in
    *\?*) printf '%s/%s?%s\n' "$base" "$database" "${source_url#*\?}" ;;
    *) printf '%s/%s\n' "$base" "$database" ;;
  esac
}

registry_url=$(database_url "$DATABASE_URL" school_registry)
registry_exists=$(psql "$DATABASE_URL" --no-psqlrc --tuples-only --no-align --set=database_name=school_registry --command \
  "SELECT EXISTS (SELECT 1 FROM pg_database WHERE datname = :'database_name')")
if [ "$registry_exists" != t ]; then
  createdb "$registry_url"
fi
echo "Restoring registry database"
pg_restore --exit-on-error --clean --if-exists --no-owner --no-acl --dbname "$registry_url" "$RESTORE_FROM/databases/registry.dump"

for dump in "$RESTORE_FROM"/databases/school_*.dump; do
  [ -f "$dump" ] || continue
  database=${dump##*/}
  database=${database%.dump}
  printf '%s\n' "$database" | grep -Eq '^school_[a-f0-9]{32}$' || { echo "Invalid tenant database filename: $database" >&2; exit 1; }
  school_id=$(psql "$registry_url" --no-psqlrc --tuples-only --no-align --set=database_name="$database" --command \
    "SELECT id::text FROM tenants WHERE database_name = :'database_name' LIMIT 1" | tr -d '[:space:]')
  printf '%s\n' "$school_id" | grep -Eq '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' || { echo "No registry tenant matches $database" >&2; exit 1; }
  target_url=$(database_url "$DATABASE_URL" "$database")
  exists=$(psql "$DATABASE_URL" --no-psqlrc --tuples-only --no-align --set=database_name="$database" --command \
    "SELECT EXISTS (SELECT 1 FROM pg_database WHERE datname = :'database_name')")
  if [ "$exists" != t ]; then
    createdb "$target_url"
  fi
  echo "Restoring $database"
  PGOPTIONS="-c app.school_id=$school_id" pg_restore --exit-on-error --clean --if-exists --no-owner --no-acl --dbname "$target_url" "$dump"
done

if [ -f "$RESTORE_FROM/private-uploads.tar.gz" ]; then
  uploads_dir=${UPLOADS_DIR:-/uploads}
  mkdir -p "$uploads_dir"
  echo "Restoring private uploads into $uploads_dir"
  tar -xzf "$RESTORE_FROM/private-uploads.tar.gz" -C "$uploads_dir"
fi

echo "Restore finished. Run the backend database migrations and verify the API before reopening traffic."
