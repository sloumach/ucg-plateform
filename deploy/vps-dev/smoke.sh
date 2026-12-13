#!/bin/bash
# Build only the already verified release. This script never uses a VPS env file.
set -euo pipefail
root=$(cd "$(dirname "$0")" && pwd)
candidate=$(realpath "${1:?candidate directory required}")
export UCG_RELEASE_SHA=${2:?commit required}
[[ $UCG_RELEASE_SHA =~ ^[0-9a-f]{40}$ ]]
node "$root/../../front/buildRelease.mjs" verify "$candidate" "$UCG_RELEASE_SHA" staging
docker build --file "$root/Dockerfile.php" --tag "ucg-vps-dev-php:$UCG_RELEASE_SHA" "$candidate/back"
docker build --file "$root/Dockerfile.web" --tag "ucg-vps-dev-web:$UCG_RELEASE_SHA" \
    --build-context "frontend=$candidate/front" "$root"

project="ucg-ci-$(openssl rand -hex 10)"
UCG_APP_KEY="base64:$(openssl rand -base64 32)"
UCG_PG_ADMIN=$(openssl rand -hex 32)
UCG_DB_PASSWORD=$(openssl rand -hex 32)
UCG_REVERB_SECRET=$(openssl rand -hex 32)
export UCG_APP_KEY UCG_PG_ADMIN UCG_DB_PASSWORD UCG_REVERB_SECRET UCG_WEB_PORT=0
stack=(docker compose --env-file /dev/null -p "$project" -f "$root/compose.yaml" -f "$root/compose.ci.yaml")
"${stack[@]}" config --quiet
cleanup() {
    [[ $project =~ ^ucg-ci-[0-9a-f]{20}$ ]] && "${stack[@]}" down -v --timeout 10
}
trap cleanup EXIT
"${stack[@]}" up -d --wait --wait-timeout 90 db
"${stack[@]}" run --rm --no-deps -T app php artisan migrate --force --no-interaction
"${stack[@]}" up -d --wait --wait-timeout 120 app reverb web
"${stack[@]}" up -d --no-deps worker scheduler
address=$("${stack[@]}" port web 8080)
[[ $address == 127.0.0.1:* ]]
bash "$root/check.sh" "${address##*:}"
sleep 5
for service in worker scheduler; do
    id=$("${stack[@]}" ps -q --status running "$service")
    [[ -n $id && $(docker inspect -f '{{.RestartCount}}' "$id") == 0 ]]
done
