#!/bin/bash
# Forced SSH command for the unprivileged ucg-deploy account.
set -euo pipefail
export PATH=/usr/bin:/bin LC_ALL=C
umask 077
fail() { printf 'UCG transfer refused: %s\n' "$1" >&2; exit 1; }
[[ $(id -un) == ucg-deploy && $(id -Gn) == ucg-deploy ]] || fail 'account'

request=${SSH_ORIGINAL_COMMAND-}
if [[ $request == 'echo UCG_ORIGINAL_TEST' ]]; then
    echo UCG_SSH_DEV_OK
    exit 0
fi
if [[ $request == ucg-activate ]]; then
    # Only the fixed unit may cross the privilege boundary. No SSH arguments or input.
    sudo -n /usr/bin/systemctl start ucg-dev-deploy.service </dev/null
    cat /run/ucg-dev-deploy.receipt
    exit 0
fi
pattern='^ucg-receive ([a-f0-9]{40}) ([a-f0-9]{64}) ([1-9][0-9]{0,8})$'
[[ $request =~ $pattern ]] || fail 'command'
revision=${BASH_REMATCH[1]}
digest=${BASH_REMATCH[2]}
size=${BASH_REMATCH[3]}
(( size <= 512 * 1024 * 1024 )) || fail 'size limit'

directory=/var/lib/ucg-deploy/incoming
[[ ! -L $directory && -d $directory && -O $directory && $(stat -c %a "$directory") == 700 ]] || fail 'directory'
cd "$directory"
exec 9<.
flock -n 9 || fail 'busy'
free=$(df -B1 --output=avail . | tail -n 1)
# An installed switch separately budgets the protected copy, import and new layers.
reserve=2048
if [[ -f /etc/systemd/system/ucg-dev-deploy.service ]]; then
    reserve=1536
fi
(( free >= size + reserve * 1024 * 1024 )) || fail 'insufficient space'

# Read one extra byte to detect oversized streams. Never unpack or execute the input.
rm -f -- .upload
trap 'rm -f -- .upload' EXIT
set -C
timeout 600 head -c "$((size + 1))" > .upload
[[ $(stat -c %s .upload) == "$size" ]] || fail 'size mismatch'
printf '%s  .upload\n' "$digest" | sha256sum --check --status || fail 'checksum'
mv -fT -- .upload images.tar.gz
printf 'UCG_RECEIVED %s %s %s\n' "$revision" "$digest" "$size"
