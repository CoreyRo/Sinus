#!/usr/bin/env bash
set -euo pipefail
umask 077

version=0.20.2
digest=4ed9dc6b03c88496964c24e12078ae9400be73bc483f4da3c7c0b6dd24a9aa89
asset=blood-scanner-linux-x86_64
release="https://github.com/hashgraph-online/blood-scanner/releases/download/v$version/$asset"

stop() { echo "Blood Scanner: $1" >&2; exit 2; }
test_gate=false
if [[ ${1:-} == --test-gate ]]; then
    test_gate=true
    shift
fi
[[ $# -le 1 ]] || stop "expected at most one project directory."
[[ $(uname -s) == Linux && $(uname -m) == x86_64 ]] || stop "Linux x86_64 is required."
project=$(cd -- "${1:-.}" 2>/dev/null && pwd -P) || stop "project directory is unavailable."
[[ -f "$project/package.blood" || -f "$project/workspace.blood" ]] || stop "Blood project manifest is missing."

scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
scanner="$scratch/$asset"
if [[ -n ${BLOOD_SCANNER_BIN+x} ]]; then
    [[ $BLOOD_SCANNER_BIN == /* && -f $BLOOD_SCANNER_BIN ]] || stop "configured scanner must be an absolute path to a file."
    cp -- "$BLOOD_SCANNER_BIN" "$scanner" 2>/dev/null || stop "could not read the configured scanner."
elif installed=$(type -P blood-scanner); then
    cp -- "$installed" "$scanner" 2>/dev/null || stop "could not read the installed scanner."
else
    curl --disable --fail --silent --location --proto '=https' --proto-redir '=https' \
        --connect-timeout 15 --max-time 120 --max-filesize 16777216 --output "$scanner" "$release" ||
        stop "could not download the pinned public release."
fi
actual=$(sha256sum -- "$scanner") || stop "could not hash the scanner."
[[ ${actual%% *} == "$digest" ]] || stop "scanner checksum mismatch."
chmod 700 "$scanner"
if [[ $test_gate == true ]]; then
    # Reuse the verified copy even on a host without a preinstalled scanner.
    BLOOD_SCANNER_BIN="$scanner" bash "$(dirname -- "$0")/test-scan-blood.sh"
fi

# The CLI exit status applies its severity threshold and required coverage checks.
# The report may contain private source evidence. Keep it out of the job log.
status=0
(
    cd -- "$scratch"
    exec env -i PATH=/usr/bin:/bin HOME="$scratch" LC_ALL=C \
        timeout --kill-after=5s 10m "$scanner" scan "$project" \
        --profile default --min-score 90 --fail-on-severity high --format json
) >/dev/null 2>&1 || status=$?
case $status in
    0) echo "Blood Scanner $version: score at least 90, complete, no high or critical findings." ;;
    1) echo "Blood Scanner $version: gate blocked. Review findings locally." >&2 ;;
    3) echo "Blood Scanner $version: required coverage is incomplete." >&2 ;;
    *) echo "Blood Scanner $version: scan could not complete (exit $status)." >&2 ;;
esac
exit "$status"
