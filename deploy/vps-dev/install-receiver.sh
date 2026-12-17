#!/bin/bash
# One-time installation by the VPS administrator. Does not reload sshd.
set -euo pipefail
export PATH=/usr/sbin:/usr/bin:/sbin:/bin LC_ALL=C
umask 077
fail() { printf 'Installation refused: %s\n' "$1" >&2; exit 1; }
(( EUID == 0 )) || fail 'use sudo'
home=/var/lib/ucg-deploy
keys=$home/.ssh/authorized_keys
receiver=/usr/local/bin/ucg-receive-dev
source_file=$(dirname "$0")/receive.sh
[[ -f $source_file && ! -L $source_file ]] || fail 'missing receive.sh'
bash -n "$source_file"
[[ $(id -Gn ucg-deploy) == ucg-deploy ]] || fail 'unexpected groups'
[[ $(getent passwd ucg-deploy | cut -d: -f6,7) == "$home:/bin/sh" ]] || fail 'unexpected account'
for dir in "$home" "$home/.ssh"; do
    [[ ! -L $dir && $(stat -c %U:%G:%a "$dir") == root:ucg-deploy:750 ]] || fail 'directory permissions'
done
exec 9<"$home/.ssh"
flock -n 9 || fail 'another installation is running'
[[ -f $keys && ! -L $keys && $(stat -c %U:%G:%a "$keys") == root:ucg-deploy:640 ]] || fail 'key permissions'
mapfile -t entries < "$keys"
[[ ${#entries[@]} == 1 ]] || fail 'expected one SSH key'
original='restrict,command="/bin/echo UCG_SSH_DEV_OK"'
restricted="restrict,command=\"$receiver\""
[[ ${entries[0]} == "$original ssh-ed25519 "* ]] || fail 'unexpected SSH command or already installed'
fingerprint=$(ssh-keygen -lf "$keys" | awk '{print $2}')
[[ $fingerprint == 'SHA256:EPzIXdzJVENy51OP2KL9lfR/sJpor4CaI2OGjHPTZm8' ]] || fail 'unexpected deployment key'
[[ ! -e $receiver && ! -L $receiver && ! -e $keys.before-transfer && ! -L $keys.before-transfer ]] || fail 'existing installation'
[[ ! -e $home/incoming && ! -L $home/incoming ]] || fail 'incoming already exists'

stage=$(mktemp "$home/.ssh/.pending.XXXXXXXX")
trap 'rm -f -- "$stage"' EXIT
printf '%s %s\n' "$restricted" "${entries[0]#"$original "}" > "$stage"
[[ $(ssh-keygen -lf "$stage" | awk '{print $2}') == "$fingerprint" ]] || fail 'key changed'
chgrp ucg-deploy "$stage"
chmod 640 "$stage"
install -o root -g root -m 755 "$source_file" "$receiver"
install -d -m 700 -o ucg-deploy -g ucg-deploy "$home/incoming"
test_reply=$(runuser -u ucg-deploy -- env SSH_ORIGINAL_COMMAND='echo UCG_ORIGINAL_TEST' "$receiver")
[[ $test_reply == UCG_SSH_DEV_OK ]] || fail 'SSH self-test'
cp -p -- "$keys" "$keys.before-transfer"
mv -T -- "$stage" "$keys"
echo 'UCG DEV - Reception installee, cle conservee, test local OK.'
