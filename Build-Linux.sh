#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "$0")"

if [[ $(uname -sm) != "Linux x86_64" ]]; then
    echo "Build Sinus on x86_64 Linux with the native Blood toolchain." >&2
    exit 1
fi

: "${WGPU_PREFIX:?Set WGPU_PREFIX to the unpacked wgpu-native v29 directory.}"
prefix=$(realpath -- "$WGPU_PREFIX")
if [[ ! -s "$prefix/lib/libwgpu_native.so" ]]; then
    echo "Missing wgpu-native library: $prefix/lib/libwgpu_native.so" >&2
    exit 1
fi

# Blood's native dependency checks reject headers resolved outside trusted roots.
for header in webgpu.h wgpu.h; do
    system_header="/usr/local/include/webgpu/$header"
    if [[ -L "$system_header" ]] || ! cmp -s "$prefix/include/webgpu/$header" "$system_header"; then
        echo "Install matching headers before building:" >&2
        echo 'sudo install -Dm644 -t /usr/local/include/webgpu "$WGPU_PREFIX"/include/webgpu/{webgpu,wgpu}.h' >&2
        exit 1
    fi
done

node scripts/build-webview.cjs
# Build before the GUI linker wrapper so exported servers can run headlessly.
node vendor/blood-host/build.cjs build harness_cli.main -o "$PWD/sinus-harness"

# Blood identifies Clang by the compiler filename.
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
export BLOOD_CC="$stage/wgpu-clang"
{
    echo '#!/usr/bin/env bash'
    printf 'prefix=%q\ncompiler=%q\n' "$prefix" "${CC:-clang-19}"
    cat <<'EOF'
exec "$compiler" -DUI_LINUX_HAS_WGPU=1 -L"$prefix/lib" \
    -Wl,-rpath,'$ORIGIN/lib' "$@"
EOF
} > "$BLOOD_CC"
chmod +x "$BLOOD_CC"

node vendor/blood-host/build.cjs build -o "$PWD/sinus"
install -Dm644 "$prefix/lib/libwgpu_native.so" lib/libwgpu_native.so
