#!/bin/sh
set -eu
: "${RESTORE_FROM:?Set RESTORE_FROM to a completed backup directory}"
: "${RESTORE_DATABASE_URL:?Set RESTORE_DATABASE_URL to a restricted backup/restore role with BYPASSRLS}"
DATABASE_URL=$RESTORE_DATABASE_URL
[ -d "$RESTORE_FROM/databases" ] || { echo "Missing backup databases directory" >&2; exit 2; }
[ -f "$RESTORE_FROM/completed-at.txt" ] || { echo "Backup is incomplete" >&2; exit 2; }
(cd "$RESTORE_FROM" && sha256sum --check SHA256SUMS)

drill_id=$(od -An -N8 -tx1 /dev/urandom | tr -d ' \n')
printf '%s\n' "$drill_id" | grep -Eq '^[a-f0-9]{16}$' || { echo "Could not create a safe temporary database prefix" >&2; exit 2; }
prefix="saptech_drill_${drill_id}"
temp_root=$(mktemp -d)
created_databases=""
cleanup() {
  for database in $created_databases; do
    case "$database" in "${prefix}"*) dropdb --if-exists "$(database_url "$DATABASE_URL" "$database")" >/dev/null 2>&1 || true ;; esac
  done
  rm -rf -- "$temp_root"
}
database_url() {
  source_url=$1 database=$2 authority=${source_url%%\?*} base=${authority%/*}
  case "$source_url" in *\?*) printf '%s/%s?%s\n' "$base" "$database" "${source_url#*\?}" ;; *) printf '%s/%s\n' "$base" "$database" ;; esac
}
trap cleanup EXIT HUP INT TERM

registry_name="${prefix}_registry"
createdb "$(database_url "$DATABASE_URL" "$registry_name")"
created_databases="$registry_name"
echo "Restoring registry into isolated database $registry_name"
pg_restore --exit-on-error --no-owner --no-acl --dbname "$(database_url "$DATABASE_URL" "$registry_name")" "$RESTORE_FROM/databases/registry.dump"
psql "$(database_url "$DATABASE_URL" "$registry_name")" --no-psqlrc --tuples-only --no-align --field-separator='|' --command \
  "SELECT id::text, database_name FROM tenants WHERE status IN ('active','suspended') ORDER BY database_name" > "$temp_root/tenants.txt"

while IFS='|' read -r school_id source_database; do
  [ -n "$school_id" ] || continue
  printf '%s\n' "$school_id" | grep -Eq '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' || { echo "Invalid tenant ID from restored registry" >&2; exit 1; }
  printf '%s\n' "$source_database" | grep -Eq '^school_([a-z0-9_]{1,20}_)?[a-f0-9]{32}$' || { echo "Invalid tenant database name from restored registry" >&2; exit 1; }
  dump="$RESTORE_FROM/databases/$source_database.dump"
  [ -f "$dump" ] || { echo "Missing dump for $source_database" >&2; exit 1; }
  temp_database="${prefix}_$(printf '%s' "$school_id" | tr -d '-')"
  createdb "$(database_url "$DATABASE_URL" "$temp_database")"
  created_databases="$created_databases $temp_database"
  echo "Restoring tenant $school_id into isolated database $temp_database"
  PGOPTIONS="-c app.school_id=$school_id" pg_restore --exit-on-error --no-owner --no-acl --dbname "$(database_url "$DATABASE_URL" "$temp_database")" "$dump"
  PGOPTIONS="-c app.school_id=$school_id" psql "$(database_url "$DATABASE_URL" "$temp_database")" --no-psqlrc --command \
    "SELECT count(*) AS students, (SELECT count(*) FROM schema_migrations) AS migrations FROM students; SELECT to_regclass('public.library_books'), to_regclass('public.admission_applications'), to_regclass('public.student_messages');" >/dev/null
done < "$temp_root/tenants.txt"

if [ -f "$RESTORE_FROM/private-uploads.tar.gz" ]; then
  tar -tzf "$RESTORE_FROM/private-uploads.tar.gz" > "$temp_root/upload-files.txt"
  if grep -Eq '(^/|(^|/)\.\.(/|$))' "$temp_root/upload-files.txt"; then echo "Upload archive contains an unsafe path" >&2; exit 1; fi
  mkdir "$temp_root/uploads"
  tar -xzf "$RESTORE_FROM/private-uploads.tar.gz" -C "$temp_root/uploads" --no-same-owner
  echo "Verified private uploads archive in an isolated temporary directory"
fi
echo "Restore drill passed. Temporary databases will be removed on exit."
