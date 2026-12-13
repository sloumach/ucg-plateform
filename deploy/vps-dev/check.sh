#!/bin/bash
# Common post-start checks for the isolated stack and the aaPanel upstream.
set -euo pipefail
port=${1:-18081}
[[ $port =~ ^[0-9]{1,5}$ ]] || exit 1
request() {
    curl --noproxy '*' -sS --max-time 10 \
        -H 'Host: ucgorg.abdessalem.tn' -H 'Origin: https://ucgorg.abdessalem.tn' \
        -H 'X-Real-IP: 127.0.0.1' -H 'Accept: application/json' \
        "http://127.0.0.1:$port$1" "${@:2}"
}
check() {
    local code
    code=$(request "$1" -o /dev/null -w '%{http_code}')
    printf '%s %s\n' "$1" "$code"
    [[ $code == "$2" ]]
}
check / 200
check /api/v1/system/status 200
check /sanctum/csrf-cookie 204
check /api/v1/auth/me 401
check /ucg-dev-source.zip 404
check /.env 404
asset=$(request / | grep -oE '/assets/[[:alnum:]_.-]+\.js' | sed -n '1p')
[[ -n $asset ]]
check "$asset" 200
