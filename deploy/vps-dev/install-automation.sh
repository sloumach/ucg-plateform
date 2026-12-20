#!/bin/bash
# One-time upgrade of the restricted receiver on the existing DEV VPS.
set -euo pipefail
export PATH=/usr/sbin:/usr/bin:/sbin:/bin LC_ALL=C
umask 077
(( EUID == 0 )) || exit 1
cd "$(dirname "$0")"
root=/opt/ucg-dev/automation
base=/opt/ucg-dev/releases/9f2b8f29269fe37b22787a4ceb1f110721980959
receiver=/usr/local/bin/ucg-receive-dev
unit=/etc/systemd/system/ucg-dev-deploy.service
rule=/etc/sudoers.d/ucg-dev-deploy
keys=/var/lib/ucg-deploy/.ssh/authorized_keys
[[ $(id -Gn ucg-deploy) == ucg-deploy && $(stat -c %U:%G:%a "$keys") == root:ucg-deploy:640 ]]
[[ $(wc -l < "$keys") == 1 ]]
grep -qF 'restrict,command="/usr/local/bin/ucg-receive-dev" ssh-ed25519 ' "$keys"
[[ $(ssh-keygen -lf "$keys" | awk '{print $2}') == 'SHA256:EPzIXdzJVENy51OP2KL9lfR/sJpor4CaI2OGjHPTZm8' ]]
echo "62e5ec0b1970c868badee99379bf40fd1295434084d5883732b9144c372372de  $receiver" | sha256sum -c -
[[ ! -L /opt/ucg-dev && $(stat -c %U:%G:%a /opt/ucg-dev) == root:root:755 ]]
for target in "$unit" "$rule" "$root"; do
    if [[ -e $target || -L $target ]]; then
        echo "STOP - existing $target" >&2
        exit 1
    fi
done
bash -n receive.sh
visudo -c -q
install -d -m 700 "$root"
install -m 600 deploy.py "$base/compose.yaml" "$base/check.sh" "$root/"
install -m 600 "$receiver" "$root/receiver.before"
cat > "$root/versions.json" <<'STATE'
{
  "active": {
    "sha": "179eefa3baada71f72d4b55459469a44bfb81279",
    "php": "sha256:96a32ffde09cd5c22d3086aaeb187078a8df1d38b3f6a8378e3c5454f5729a27",
    "web": "sha256:8a68316851bd6a4a7e8818d0f018ce14fca7d39ddeae52670e178a5e519a4f4a"
  },
  "previous": {
    "sha": "9f2b8f29269fe37b22787a4ceb1f110721980959",
    "php": "sha256:89d7229afe8246d64c422b6cc274b4ec7b9a749f9defe9ae6962e3d3269267fc",
    "web": "sha256:ca23be35578f8751d6ff3030f5959f3f9699badf01b51a707c05f0420d9e1157"
  }
}
STATE
python3 -I "$root/deploy.py" check
cat > "$root/service" <<'UNIT'
[Unit]
Description=UCG DEV verified application deployment
After=docker.service network-online.target

[Service]
Type=oneshot
WorkingDirectory=/opt/ucg-dev/automation
UMask=0077
ExecStart=/usr/bin/python3 -I -u /opt/ucg-dev/automation/deploy.py apply
TimeoutStartSec=40min
UNIT
echo 'ucg-deploy ALL=(root) NOPASSWD: /usr/bin/systemctl start ucg-dev-deploy.service' > "$root/sudoers"
visudo -cf "$root/sudoers"
install -m 644 "$root/service" "$unit"
systemctl daemon-reload
[[ $(systemctl show -p LoadState --value ucg-dev-deploy.service) == loaded ]]
install -m 440 "$root/sudoers" "$rule"
visudo -c -q
sudo -n -l -U ucg-deploy /usr/bin/systemctl start ucg-dev-deploy.service >/dev/null
stage=$(mktemp /usr/local/bin/.ucg-receiver.XXXXXXXX)
install -m 755 receive.sh "$stage"
[[ $(runuser -u ucg-deploy -- env SSH_ORIGINAL_COMMAND='echo UCG_ORIGINAL_TEST' "$stage") == UCG_SSH_DEV_OK ]]
mv -T "$stage" "$receiver"
echo 'UCG AUTOMATION INSTALLED - no deployment started'
