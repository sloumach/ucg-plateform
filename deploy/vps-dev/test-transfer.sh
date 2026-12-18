#!/bin/bash
# Offline tests of the workflow's two read-only GitHub API gates.
set -euo pipefail
workflow="$(dirname "$0")/../../.github/workflows/vps-dev-transfer.yml"
step() {
    awk -v name="$1" '
        /^      - name:/ { selected = index($0, name) > 0; body = 0 }
        selected && /^        run: \|/ { body = 1; next }
        body && /^          / { print substr($0, 11) }
    ' "$workflow"
}
candidate=$(step 'Require the latest successful preparation')
recheck=$(step 'Recheck main after downloading')
[[ -n $candidate && -n $recheck ]]

export GITHUB_REPOSITORY=example/ucg GITHUB_SHA=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
export SOURCE_RUN=123 SOURCE_ATTEMPT=2 GITHUB_EVENT_NAME=workflow_run
export GITHUB_OUTPUT=/dev/stdout
head_sha=$GITHUB_SHA
fields=(123 2 "$GITHUB_REPOSITORY" main "$GITHUB_SHA" push completed success)
gh() {
    [[ $1 == api && $3 == --jq ]] || return 1
    case "$2" in
        "repos/$GITHUB_REPOSITORY/git/ref/heads/main") echo "$head_sha" ;;
        "repos/$GITHUB_REPOSITORY/actions/workflows/release-candidate.yml/runs?branch=main&event=push&head_sha=$GITHUB_SHA&per_page=1")
            local IFS=$'\t'
            echo "${fields[*]}" ;;
        *) return 1 ;;
    esac
}
export -f gh
run_step() {
    # Use a separate shell so that expected failures still exercise errexit.
    { declare -p fields head_sha; printf '%s\n' "$1"; } | bash --noprofile --norc
}
reject() {
    if run_step "$1" >/dev/null; then echo "Unexpected acceptance: $2" >&2; exit 1; fi
}
[[ $(run_step "$candidate") == run_id=123 ]]
run_step "$recheck"
wrong=(124 1 other/repo staging bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb workflow_dispatch in_progress failure)
for i in "${!wrong[@]}"; do
    saved=${fields[i]}
    fields[i]=${wrong[i]}
    reject "$candidate" "field $i"
    fields[i]=$saved
done
fields=()
reject "$candidate" 'missing candidate'
fields=(123 2 "$GITHUB_REPOSITORY" main "$GITHUB_SHA" push completed success)
GITHUB_EVENT_NAME=workflow_dispatch
SOURCE_RUN='' SOURCE_ATTEMPT=''
[[ $(run_step "$candidate") == run_id=123 ]]
head_sha=cccccccccccccccccccccccccccccccccccccccc
reject "$candidate" 'stale main'
reject "$recheck" 'main updated during download'
echo 'Transfer gates OK'
