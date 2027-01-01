#!/bin/sh
set -eu

: "${DATABASE_URL:?Set DATABASE_URL for backups}"
DATABASE_URL=${BACKUP_DATABASE_URL:-$DATABASE_URL}

BACKUP_DIR=${BACKUP_DIR:-/backups}
RETENTION_DAYS=${BACKUP_RETENTION_DAYS:-14}
case "$RETENTION_DAYS" in ''|*[!0-9]*) echo "BACKUP_RETENTION_DAYS must be a positive integer" >&2; exit 1 ;; esac
[ "$RETENTION_DAYS" -gt 0 ] || { echo "BACKUP_RETENTION_DAYS must be a positive integer" >&2; exit 1; }
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
DEST="$BACKUP_DIR/$STAMP"
PARTIAL="$DEST.partial"
mkdir -p "$PARTIAL/databases"
chmod 700 "$PARTIAL" "$PARTIAL/databases"
cleanup_partial() { rm -rf -- "$PARTIAL"; }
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

registry_url=$(database_url "$DATABASE_URL" school_registry)
echo "Creating registry backup: $STAMP"
pg_dump --format=custom --no-owner --no-acl "$registry_url" > "$PARTIAL/databases/registry.dump"
pg_restore --list "$PARTIAL/databases/registry.dump" >/dev/null

echo "Discovering active and suspended school databases"
DATABASES=$(psql "$registry_url" --no-psqlrc --tuples-only --no-align --field-separator='|' --command \
  "SELECT id::text, database_name FROM tenants WHERE status IN ('active', 'suspended') ORDER BY database_name")
for tenant in $DATABASES; do
  school_id=${tenant%%|*}
  database=${tenant#*|}
  printf '%s\n' "$school_id" | grep -Eq '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' || { echo "Invalid tenant ID in registry" >&2; exit 1; }
  compact_school_id=$(printf '%s' "$school_id" | tr -d '-')
  printf '%s\n' "$database" | grep -Eq "^school_([a-z0-9_]{1,20}_)?${compact_school_id}$" || { echo "Invalid tenant database name in registry" >&2; exit 1; }
  echo "Creating tenant backup: $database"
  tenant_url=$(database_url "$DATABASE_URL" "$database")
  PGOPTIONS="-c app.school_id=$school_id" pg_dump --format=custom --no-owner --no-acl "$tenant_url" > "$PARTIAL/databases/$database.dump"
  pg_restore --list "$PARTIAL/databases/$database.dump" >/dev/null
done

if [ -d /uploads ]; then
  echo "Archiving private uploads"
  tar -czf "$PARTIAL/private-uploads.tar.gz" -C /uploads .
  tar -tzf "$PARTIAL/private-uploads.tar.gz" >/dev/null
fi

date -u +%Y-%m-%dT%H:%M:%SZ > "$PARTIAL/completed-at.txt"
cd "$PARTIAL"
find . -type f ! -name SHA256SUMS -exec sha256sum {} \; > SHA256SUMS
cd - >/dev/null
chown -R 1000:1000 "$PARTIAL"
mv -- "$PARTIAL" "$DEST"
if [ -n "${BACKUP_S3_URI:-}" ]; then
  case "$BACKUP_S3_URI" in s3://*) ;; *) echo "BACKUP_S3_URI must start with s3://" >&2; exit 1 ;; esac
  echo "Copying completed backup to configured offsite storage"
  if [ -n "${S3_ENDPOINT_URL:-}" ]; then
    aws s3 sync "$DEST" "${BACKUP_S3_URI%/}/$STAMP/" --endpoint-url "$S3_ENDPOINT_URL" --sse AES256 --no-progress
  else
    aws s3 sync "$DEST" "${BACKUP_S3_URI%/}/$STAMP/" --sse AES256 --no-progress
  fi
  date -u +%Y-%m-%dT%H:%M:%SZ > "$DEST/offsite-uploaded-at.txt"
  if [ -n "${S3_ENDPOINT_URL:-}" ]; then
    aws s3 cp "$DEST/offsite-uploaded-at.txt" "${BACKUP_S3_URI%/}/$STAMP/offsite-uploaded-at.txt" --endpoint-url "$S3_ENDPOINT_URL" --sse AES256 --no-progress
  else
    aws s3 cp "$DEST/offsite-uploaded-at.txt" "${BACKUP_S3_URI%/}/$STAMP/offsite-uploaded-at.txt" --sse AES256 --no-progress
  fi
fi
find "$BACKUP_DIR" -mindepth 1 -maxdepth 1 -type d -mtime "+$RETENTION_DAYS" -exec rm -rf -- {} +
trap - EXIT HUP INT TERM
echo "Backup completed: $DEST"
