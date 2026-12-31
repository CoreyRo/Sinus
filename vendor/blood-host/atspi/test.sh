#!/usr/bin/env bash
set -euo pipefail
ui_root=${1:?Expected the patched Blood ui package directory}
: "${AT_SPI_BUS_ADDRESS:?Run with a private AT-SPI bus and registry}"
here=$(cd "$(dirname "$0")" && pwd)
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
SINUS_REQUIRE_ATSPI=1 bash "$here/build.sh" "$ui_root" "$stage"
read -r -a flags <<<"$(pkg-config --cflags --libs atk)"
"${CC:-cc}" -std=c11 -Wall -Wextra -Werror -I"$ui_root" "$here/test.c" \
    -L"$stage" -lsinus-atspi -Wl,-rpath,"$stage" "${flags[@]}" -o "$stage/test"
"$stage/test"
