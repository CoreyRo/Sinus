#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "$0")/.."

version=$(sed -n 's/^[[:space:]]*version: "\([^"]*\)"[[:space:]]*$/\1/p' package.blood)
dpkg --validate-version "$version"
archive=dist/Sinus-linux-x86_64.tar.gz
output="dist/sinus_${version}_amd64.deb"
stage=$(mktemp -d)
partial=
trap 'rm -rf -- "$stage"; if [[ -n $partial ]]; then rm -f -- "$partial"; fi' EXIT

root="$stage/root"
app="$root/usr/lib/sinus"
install -d "$root/DEBIAN" "$app"
tar -xzf "$archive" -C "$app" --strip-components=1 --no-same-owner
if [[ $(LC_ALL=C file -b "$app/sinus") != "ELF 64-bit LSB "*"executable, x86-64"* ]]; then
    echo "Expected an x86-64 Linux executable in $archive." >&2
    exit 1
fi
test -x "$app/sinus-webview"
test -x "$app/sinus-harness"
test -s "$app/lib/libwgpu_native.so"
test -s "$app/lib/libsinus-atspi.so"
install -Dm644 "$app/sinus.desktop" "$root/usr/share/applications/sinus.desktop"
install -Dm644 "$app/assets/Orbit.svg" "$root/usr/share/icons/hicolor/scalable/apps/sinus.svg"
install -Dm644 "$app/LICENSE" "$root/usr/share/doc/sinus/copyright"
rm -- "$app/sinus.desktop" "$app/install.sh"

# The desktop app loads its bundled fonts, examples and artwork relative to cwd.
install -d "$root/usr/bin"
cat > "$root/usr/bin/sinus" <<'EOF'
#!/bin/sh
cd /usr/lib/sinus || exit 1
exec /usr/lib/sinus/sinus "$@"
EOF
find "$app" -type d -exec chmod 755 {} +
find "$app" -type f -exec chmod 644 {} +
chmod 755 "$app/sinus" "$app/sinus-webview" "$app/sinus-harness" "$root/usr/bin/sinus"

# Only the local Pulse 0.2.0 build predates the rename. Let dpkg retire
# its package-owned files without touching per-user workspaces.
cat > "$root/DEBIAN/control" <<EOF
Package: sinus
Version: $version
Architecture: amd64
Conflicts: pulse (= 0.2.0)
Replaces: pulse (= 0.2.0)
Section: devel
Priority: optional
Maintainer: CoreyRo <CoreyRo@users.noreply.github.com>
Depends: libc6 (>= 2.38), libgcc-s1, libvulkan1, libwayland-client0, libxcb1, libxcb-randr0, libxkbcommon0, libfreetype6, libharfbuzz0b, libfontconfig1, libdbus-1-3, libatk1.0-0t64, libatk-bridge2.0-0t64, at-spi2-core
Recommends: fonts-dejavu-core, xdg-utils, curl, git, mesa-vulkan-drivers | vulkan-icd
Description: Sinus workspace for coding agents with the Serum IDE
 Run local coding agents side by side, review changes, and edit projects.
 Written in Blood by Corey Rodems.
EOF
chmod 644 "$root/DEBIAN/control"

partial=$(mktemp "dist/.sinus.XXXXXXXX.deb")
dpkg-deb --root-owner-group -Zxz --build "$root" "$partial"
chmod 644 "$partial"
mv -f -- "$partial" "$output"
echo "Packaged $output"
