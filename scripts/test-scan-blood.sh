#!/usr/bin/env bash
# Exercise the real gate and pinned scanner using disposable project directories.
set -euo pipefail
umask 077
: "${BLOOD_SCANNER_BIN:?Set an absolute path to the locally provisioned v0.16.1 scanner.}"
gate="$(cd -- "$(dirname -- "$0")" && pwd -P)/scan-blood.sh"
fixtures=$(mktemp -d)
trap 'rm -rf -- "$fixtures"' EXIT

expect() {
    local expected=$1 label=$2 project=$3 binary=${4:-$BLOOD_SCANNER_BIN} status=0 report
    report=$(BLOOD_SCANNER_BIN="$binary" bash "$gate" "$project" 2>&1) || status=$?
    if [[ $status -ne $expected || $report == *"$fixtures"* || $report == *'private-fixture-marker'* || $report == *$'\n'* ]]; then
        printf 'FAIL %s: expected exit %s and a single redacted status line; got exit %s.\n' "$label" "$expected" "$status" >&2
        exit 1
    fi
    printf 'PASS %s (exit %s)\n' "$label" "$status"
}

mkdir -p "$fixtures/good" "$fixtures/high/.github/workflows" "$fixtures/incomplete" "$fixtures/empty"
printf 'Package { name: "fixture", version: "1.0.0", entry: "fixture.main" }\n' > "$fixtures/good/package.blood"
printf 'namespace fixture\npub fn main() -> u8 { 0 }\n' > "$fixtures/good/main.blood"
cp -- "$fixtures/good/"{package.blood,main.blood} "$fixtures/high/"
# The fixture declares broad permissions. It has no jobs and is never submitted to Actions.
printf 'name: private-fixture-marker\non: [push]\npermissions: write-all\njobs: {}\n' > "$fixtures/high/.github/workflows/fixture.yml"
cp -- "$fixtures/good/package.blood" "$fixtures/incomplete/"
# A Blood source that cannot be decoded must leave coverage incomplete.
printf '\377\000' > "$fixtures/incomplete/main.blood"

expect 0 'complete project' "$fixtures/good"
expect 1 'high severity' "$fixtures/high"
expect 3 'required source unavailable' "$fixtures/incomplete"
expect 2 'missing manifest' "$fixtures/empty"
expect 2 'missing configured scanner' "$fixtures/good" "$fixtures/absent"
expect 2 'checksum mismatch' "$fixtures/good" "$fixtures/good/main.blood"
