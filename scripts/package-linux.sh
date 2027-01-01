#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "$0")/.."

for executable in sinus sinus-webview sinus-harness; do
    if [[ ! -x $executable || $(LC_ALL=C file -b "$executable") != "ELF 64-bit LSB "*"executable, x86-64"* ]]; then
        echo "Run bash Build-Linux.sh to build the Linux x86_64 executable $executable." >&2
        exit 1
    fi
done
: "${WGPU_PREFIX:?Set WGPU_PREFIX to the same wgpu-native directory used for the build.}"
cmp lib/libwgpu_native.so "$WGPU_PREFIX/lib/libwgpu_native.so"
echo "be0d8270dd9d78e1039eeb413ee21be8a89776a752e56d6b0f57eefbbc2d749c  lib/libwgpu_native.so" | sha256sum --check

mkdir -p dist
stage=$(mktemp -d dist/.sinus.XXXXXXXX)
trap 'rm -rf -- "$stage"' EXIT
app="$stage/Sinus"
install -d "$app/assets/compat"
install -m 755 sinus sinus-webview sinus-harness install.sh "$app/"
install -Dm644 lib/libwgpu_native.so "$app/lib/libwgpu_native.so"
[[ -s lib/libsinus-atspi.so ]] || { echo 'Build with SINUS_REQUIRE_ATSPI=1 and the ATK bridge development packages before packaging.' >&2; exit 1; }
install -Dm755 lib/libsinus-atspi.so "$app/lib/libsinus-atspi.so"
install -d "$app/licenses/sinus-webview" "$app/licenses/wgpu-native"
install -m 644 vendor/sinus-webview/{LICENSE,PROVENANCE.md} "$app/licenses/sinus-webview/"
install -m 644 "$WGPU_PREFIX"/LICENSE.{APACHE,MIT} "$app/licenses/wgpu-native/"
install -m 644 assets/{Orbit,Sinus,Serum,Serum-icon}.svg "$app/assets/"
install -m 644 assets/Aorta-Icon-coral-64x64.png assets/Aorta-Logo-coral-860x256.png "$app/assets/"
install -m 644 assets/compat/{api,host,types}.cjs "$app/assets/compat/"
install -m 644 README.md LICENSE TRADEMARKS.md THIRD_PARTY_NOTICES.md "$app/"
test -s licenses/wgpu-deps/NOTICE.txt
cp -R licenses/blood licenses/wgpu-deps "$app/licenses/"
cp -R fonts examples "$app/"
# Package public Studio examples and schemas only. Exports may contain private graph text.
install -d "$app/docs"
for item in docs/*; do
    [[ $item == docs/harness-studio ]] || cp -R "$item" "$app/docs/"
done
while IFS= read -r item; do
    item=${item%$'\r'}
    [[ $item == docs/harness-studio/* ]] || continue
    install -Dm644 "$item" "$app/$item"
done < scripts/harness-source.txt

cat > "$app/sinus.desktop" <<'EOF'
[Desktop Entry]
Type=Application
Name=Sinus
Comment=Work with local coding agents and the Serum editor
Exec=sinus
Icon=sinus
Terminal=false
Categories=Development;IDE;
EOF

archive=Sinus-linux-x86_64.tar.gz
tar -czf "$stage/$archive" -C "$stage" Sinus
mv -f "$stage/$archive" "dist/$archive"
echo "Packaged dist/$archive"
