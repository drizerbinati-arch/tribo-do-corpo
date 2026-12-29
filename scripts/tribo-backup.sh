#!/bin/sh
# Dedicated worker: no Docker socket, no network listener. Local protected backups only.
set -u
umask 077
dir=/backups
status=/backup-status
mkdir -p "$dir" "$status" || exit 1
chmod 700 "$dir" || exit 1
chmod 755 "$status" || exit 1
stamp() { date -u '+%Y-%m-%dT%H:%M:%SZ'; }
last=''
bytes=0
if [ -r "$dir/.last" ]; then read -r last bytes < "$dir/.last" || true; fi
publish() {
  tmp="$status/status.tmp"
  printf '{"status":"%s","at":"%s","lastSuccess":"%s","bytes":%s}\n' "$1" "$(stamp)" "$last" "${bytes:-0}" > "$tmp" &&
    chmod 644 "$tmp" && mv -f "$tmp" "$status/status.json"
}
if [ "${BACKUP_ENABLED:-false}" != "true" ]; then publish disabled; while :; do sleep 3600; done; fi
retention="${BACKUP_RETENTION_DAYS:-7}"
case "$retention" in ''|*[!0-9]*) retention=7;; esac
[ "$retention" -ge 2 ] && [ "$retention" -le 30 ] || retention=7
while :; do
  datekey=$(date -u '+%Y-%m-%d')
  final="$dir/tribo-$datekey"
  # A completed directory is immutable; a restart on the same day doesn't overwrite it.
  if [ -d "$final" ] && [ -s "$final/db.dump" ] && [ -s "$final/photos.tar.gz" ]; then
    if [ "${last%%T*}" != "$datekey" ]; then last=$(date -u -r "$final" '+%Y-%m-%dT%H:%M:%SZ'); bytes=$(du -sk "$final" | awk '{printf "%.0f",$1*1024}'); fi
    publish success
    sleep 900
    continue
  fi
  publish running
  temp=$(mktemp -d "$dir/.partial.XXXXXXXX") || { publish error; sleep 300; continue; }
  if pg_dump --no-password --format=custom --no-owner --no-privileges --file="$temp/db.dump" >/dev/null 2>&1 &&
     pg_restore --list "$temp/db.dump" >/dev/null 2>&1 &&
     tar -czf "$temp/photos.tar.gz" -C /photos . >/dev/null 2>&1 &&
     tar -tzf "$temp/photos.tar.gz" >/dev/null 2>&1 &&
     (cd "$temp" && sha256sum db.dump photos.tar.gz > SHA256SUMS && sha256sum -c SHA256SUMS >/dev/null) &&
     [ ! -e "$final" ] && mv "$temp" "$final"; then
    last=$(stamp); bytes=$(du -sk "$final" | awk '{printf "%.0f",$1*1024}')
    printf '%s %s\n' "$last" "$bytes" > "$dir/.last.tmp" && mv "$dir/.last.tmp" "$dir/.last"
    publish success
    # Remove old completed backups only after a verified new local backup.
    find "$dir" -mindepth 1 -maxdepth 1 -type d -name 'tribo-????-??-??' -mtime +"$retention" -exec rm -rf -- {} \;
    # Clean abandoned partials older than one day; never remove a completed backup on error.
    find "$dir" -mindepth 1 -maxdepth 1 -type d -name '.partial.*' -mtime +1 -exec rm -rf -- {} \;
    sleep 900
  else
    rm -rf -- "$temp"
    publish error
    sleep 300
  fi
done
