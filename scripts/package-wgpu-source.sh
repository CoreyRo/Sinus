#!/usr/bin/env bash
# Run on Linux with Cargo 1.91.1, curl, GNU tar and gzip.
set -euo pipefail
export LC_ALL=C
mkdir -p "${1:-dist}"
out=$(realpath "${1:-dist}")
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cd "$work"

name=wgpu-native-29.0.1.1-source
native=6aed50955d934ac36049ba8d002034841633ae02
headers=673658bc2bd70ec39fc55ebe6bb0173cf6d0a603
glfw=b35641f4a3c62aa86a0b3c983d163bc0fe36026d

fetch() {
    local repo=$1 commit=$2 sha=$3 dest=$4
    curl -fsSL --retry 3 "https://codeload.github.com/$repo/tar.gz/$commit" -o source.tar.gz
    echo "$sha  source.tar.gz" | sha256sum --check
    mkdir -p "$dest"
    tar -xzf source.tar.gz --strip-components=1 -C "$dest"
}

fetch gfx-rs/wgpu-native "$native" bff001ca2f891d13dd9b5bd1fd6efc2003c54cfed9cdb21d3f84fc16d549e335 "$name"
fetch webgpu-native/webgpu-headers "$headers" 6754c6c2465c79a954f7c04c7890c9f00b7ecce8addbe01b5056e860ba3933e6 "$name/ffi/webgpu-headers"
fetch glfw/glfw "$glfw" a183c1e033328e253b64e95bbec038b45c3d371afb0065f5ae9355de149d466d "$name/examples/vendor/glfw"

cd "$name"
mkdir .cargo
cargo vendor --locked --versioned-dirs vendor > .cargo/config.toml
# Verify the full dependency graph using only the contents being shipped.
CARGO_HOME="$work/empty" cargo metadata --frozen --format-version 1 > /dev/null
cat > SINUS-BUILD.txt <<EOF
Sinus uses libwgpu_native.so from the upstream Linux x86_64 release.
https://github.com/gfx-rs/wgpu-native/releases/tag/v29.0.1.1
wgpu-linux-x86_64-release.zip SHA-256
95a4d90c071005a98d03eab348beaa6b07e16eb00d1dcdb9f8348f75eb97ec5a

Upstream source revisions
https://github.com/gfx-rs/wgpu-native/tree/$native
https://github.com/webgpu-native/webgpu-headers/tree/$headers
https://github.com/glfw/glfw/tree/$glfw

The vendor directory contains the Cargo.lock dependencies and their license
files. Cargo reads them through .cargo/config.toml. See LICENSE.MIT and
LICENSE.APACHE for wgpu-native and .github/workflows/cd.yml for upstream CI.

On Linux x86_64 install Rust 1.91 with Cargo, a C toolchain and libclang
development files. From the extracted directory run

    WGPU_NATIVE_VERSION=v29.0.1.1 cargo build --release --frozen --target x86_64-unknown-linux-gnu

The library is target/x86_64-unknown-linux-gnu/release/libwgpu_native.so.
To use a modified build in a writable Sinus installation, close Sinus,
replace lib/libwgpu_native.so in its application directory with this file
and restart Sinus.
EOF
cd ..
tar --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner --mode='u+rwX,go+rX,go-w' \
    -cf - "$name" | gzip -n > "$work/$name.tar.gz"
mv "$work/$name.tar.gz" "$out/"
