#!/bin/bash
set -euo pipefail
test "$(id -u)" -ne 0 || { echo 'Use an unprivileged toolchain image user.' >&2; exit 1; }
test "$(uname -m)" = x86_64
. /etc/os-release
test "$ID" = ubuntu
test "$VERSION_ID" = 24.04
for tool in blood clang-19 ld.lld-19 git node xvfb-run xdotool; do command -v "$tool" >/dev/null; done
blood --version | grep -Eq '^blood 0\.0\.29([[:space:]]|$)'
node --version | grep -Eq '^v22\.'
test -r "$WGPU_PREFIX/include/webgpu/webgpu.h"
test -x "$BLOOD_SCANNER_BIN"
printf '%s  %s\n' d9bc2eb4d8fe52df0425fff0ac9dee65c7c9a5022612ac961c61a0935d8ef31e "$BLOOD_SCANNER_BIN" | sha256sum --check --status
role=${1:-build}
case "$role" in
    build) ;;
    release)
        for tool in gh pwsh cargo rustc curl tar gzip; do command -v "$tool" >/dev/null || { echo "Missing release tool: $tool" >&2; exit 1; }; done
        cargo --version | grep -Eq '^cargo 1\.91\.1([[:space:]]|$)'
        rustc --version | grep -Eq '^rustc 1\.91\.1([[:space:]]|$)'
        pwsh -NoProfile -Command 'if ($PSVersionTable.PSVersion -lt [version]"7.4") { exit 1 }'
        ;;
    *) echo 'Unexpected runner role.' >&2; exit 2 ;;
esac
dir=$(mktemp -d)
cd "$dir"
tar -xzf /tmp/sinus-actions-runner.tgz
if [[ ${2:-run} == check ]]; then
    ./bin/Runner.Listener --version | grep -Fx '2.339.1'
    exit 0
fi
IFS= read -r ACTIONS_RUNNER_INPUT_JITCONFIG
# The Docker host can run on Windows, where WriteLine terminates input with CRLF.
ACTIONS_RUNNER_INPUT_JITCONFIG=${ACTIONS_RUNNER_INPUT_JITCONFIG%$'\r'}
export ACTIONS_RUNNER_INPUT_JITCONFIG
exec ./bin/Runner.Listener run
