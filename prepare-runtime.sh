#!/usr/bin/env bash
set -euo pipefail
umask 077
test "$(uname -m)" = x86_64
root=$(mktemp -d /tmp/pg-recovery-runtime-XXXXXXXXXX)
container=''
ready=false
cleanup() {
  if [[ "$container" =~ ^[a-f0-9]{12,64}$ ]]; then docker rm -v "$container" >/dev/null; fi
  if [[ "$ready" != true && "$root" =~ ^/tmp/pg-recovery-runtime-[a-zA-Z0-9]{6,}$ && "$(realpath -- "$root")" = "$root" ]]; then rm -rf -- "$root"; fi
}
trap cleanup EXIT
image=$(node runtime-policy.cjs --image)
docker pull --platform linux/amd64 "$image"
# Never start this container or pass credentials to Docker. Only copy public binaries.
container=$(docker create --platform linux/amd64 --network none "$image")
test "$container" != ''
mkdir -p "$root/usr/lib/postgresql" "$root/usr/share/postgresql" "$root/vendor-libraries" "$root/libraries"
docker cp "$container:/usr/lib/postgresql/18" "$root/usr/lib/postgresql/"
docker cp "$container:/usr/share/postgresql/18" "$root/usr/share/postgresql/"
docker cp "$container:/usr/lib/x86_64-linux-gnu/." "$root/vendor-libraries/"
for pattern in 'libicu*.so.76*' 'libxml2.so.2*' 'libldap.so.2*' 'liblber.so.2*'; do
  found=false
  for library in "$root"/vendor-libraries/$pattern; do
    if [[ -f "$library" || -L "$library" ]]; then cp -P -- "$library" "$root/libraries/"; found=true; fi
  done
  test "$found" = true
done
# Keep the host's glibc and locale data. No libc, loader, NSS or unrelated libraries are selected.
test "$(realpath -- "$root/vendor-libraries")" = "$root/vendor-libraries"
rm -rf -- "$root/vendor-libraries"
printf '%s\n' "$image" > "$root/runtime-image.txt"
node runtime-policy.cjs --verify "$root"
printf 'ISOLATED_PG_RUNTIME=%s\n' "$root" >> "$GITHUB_ENV"
ready=true
