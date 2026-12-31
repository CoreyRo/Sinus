#!/usr/bin/env bash
set -euo pipefail
ui_root=${1:?Expected the patched Blood ui package directory}
out=${2:?Expected a private output directory}
mkdir -p "$out"
if ! pkg-config --exists atk atk-bridge-2.0; then
    echo 'Linux assistive activation requires libatk-bridge2.0-dev and libatk1.0-dev.' >&2
    if [[ ${SINUS_REQUIRE_ATSPI:-0} == 1 ]]; then exit 1; fi
    rm -f -- "$out/libsinus-atspi.so"
    exit 0
fi
stage=$(mktemp "$out/.atspi.XXXXXXXX")
trap 'rm -f -- "$stage"' EXIT
read -r -a flags <<<"$(pkg-config --cflags atk atk-bridge-2.0)"
read -r -a libs <<<"$(pkg-config --libs atk atk-bridge-2.0)"
"${CC:-cc}" -std=c11 -Wall -Wextra -Werror -fPIC -shared -Wl,-z,defs \
    -I"$ui_root" "${flags[@]}" "$(dirname "$0")/bridge.c" "${libs[@]}" -o "$stage"
chmod 755 "$stage"
mv -f -- "$stage" "$out/libsinus-atspi.so"
