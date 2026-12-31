#!/bin/sh
set -eu

: "${REGISTRY_DATABASE_URL:?Set REGISTRY_DATABASE_URL for backups}"
: "${TENANT_DATABASE_PROVISIONER_URL:?Set TENANT_DATABASE_PROVISIONER_URL for backups}"

BACKUP_DIR=${BACKUP_DIR:-/backups}
RETENTION_DAYS=${BACKUP_RETENTION_DAYS:-14}
case "$RETENTION_DAYS" in ''|*[!0-9]*) echo "BACKUP_RETENTION_DAYS must be a positive integer" >&2; exit 1 ;; esac
[ "$RETENTION_DAYS" -gt 0 ] || { echo "BACKUP_RETENTION_DAYS must be a positive integer" >&2; exit 1; }
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
DEST="$BACKUP_DIR/$STAMP"
mkdir -p "$DEST/databases"
chmod 700 "$DEST" "$DEST/databases"
cleanup_partial() { rm -rf -- "$DEST"; }
trap cleanup_partial EXIT HUP INT TERM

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

echo "Creating registry backup: $STAMP"
pg_dump --format=custom --no-owner --no-acl "$REGISTRY_DATABASE_URL" > "$DEST/databases/registry.dump"

echo "Discovering active and suspended school databases"
DATABASES=$(psql "$REGISTRY_DATABASE_URL" --no-psqlrc --tuples-only --no-align --field-separator='|' --command \
  "SELECT id::text, database_name FROM tenants WHERE status IN ('active', 'suspended') ORDER BY database_name")
for tenant in $DATABASES; do
  school_id=${tenant%%|*}
  database=${tenant#*|}
  printf '%s\n' "$school_id" | grep -Eq '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' || { echo "Invalid tenant ID in registry" >&2; exit 1; }
  printf '%s\n' "$database" | grep -Eq '^school_[a-f0-9]{32}$' || { echo "Invalid tenant database name in registry" >&2; exit 1; }
  echo "Creating tenant backup: $database"
  tenant_url=$(database_url "$TENANT_DATABASE_PROVISIONER_URL" "$database")
  PGOPTIONS="-c app.school_id=$school_id" pg_dump --format=custom --no-owner --no-acl "$tenant_url" > "$DEST/databases/$database.dump"
done

if [ -d /uploads ]; then
  echo "Archiving private uploads"
  tar -czf "$DEST/private-uploads.tar.gz" -C /uploads .
fi

date -u +%Y-%m-%dT%H:%M:%SZ > "$DEST/completed-at.txt"
find "$BACKUP_DIR" -mindepth 1 -maxdepth 1 -type d -mtime "+$RETENTION_DAYS" -exec rm -rf -- {} +
trap - EXIT HUP INT TERM
echo "Backup completed: $DEST"
