#!/usr/bin/env bash
# Run on Linux x86_64 against trusted, locally staged release assets.
set -euo pipefail
trap 'echo "Failed at line $LINENO: $BASH_COMMAND" >&2' ERR
case ${1:-} in
    Sinus) version=0.3.0 ;;
    Serum) version=0.2.0 ;;
    *) echo "Usage: bash $0 Sinus|Serum DIST [PREVIOUS_DIST]" >&2; exit 2 ;;
esac
[[ $(uname -sm) == 'Linux x86_64' ]]
product=$1
name=${product,,}
dist=$(realpath -e -- "${2:?Missing release directory}")
if [[ -n ${3:-} ]]; then previous=$(realpath -e -- "$3"); fi
archive=$product-linux-x86_64.tar.gz
root=$(mktemp -d /tmp/setup.XXXXXXXX)
trap 'rm -rf -- "$root"' EXIT
cd "$root"
mkdir bin tmp
export PATH="$root/bin:/usr/bin:/bin" TMPDIR="$root/tmp" LC_ALL=C
unset TAR_OPTIONS LD_LIBRARY_PATH

verify_asset() (
    cd "$1"
    awk -v file="$2" '$2 == file || $2 == "*"file {
        if (NF != 2) exit 1
        print $1 "  " file
        n++
    } END { if (n != 1) exit 1 }' SHA256SUMS.txt | sha256sum --strict --check
)
verify_asset "$dist" install.sh
verify_asset "$dist" "$archive"
sha256sum "$dist/install.sh" "$dist/$archive" "$dist/SHA256SUMS.txt"

# Enforce the precise download contract without contacting a repository.
cat > bin/gh <<'SH'
#!/bin/sh
set -eu
test "$#" = 12
test "$1 $2 $3 $4 $5" = "release download --repo CoreyRo/$product --dir"
test "$7 $8 $9 ${10} ${11} ${12}" = "--pattern $archive --pattern SHA256SUMS.txt -- v$expected_version"
case "$6/" in "$HOME/.local/opt/"*) ;; *) exit 1 ;; esac
cp -- "$dist/$archive" "$dist/SHA256SUMS.txt" "$6/"
touch "$HOME/downloaded"
SH
chmod 755 bin/gh
isolate() {
    env -i PATH="$PATH" HOME="$HOME" XDG_DATA_HOME="$HOME/.local/share" \
        XDG_CONFIG_HOME="$HOME/.config" XDG_CACHE_HOME="$HOME/.cache" \
        XDG_RUNTIME_DIR="$HOME/runtime" TMPDIR="$TMPDIR" LC_ALL=C \
        product="$product" expected_version="$version" archive="$archive" dist="$dist" "$@"
}
new_home() {
    export HOME="$root/$1 home"
    app="$HOME/.local/opt/$name"
    launcher="$HOME/.local/bin/$name"
    data="$HOME/.local/share"
    mkdir -p "$HOME/runtime" "$data/pulse" "$data/serum" "$HOME/.config/serum"
    chmod 700 "$HOME/runtime"
    echo '{"marker":"history"}' > "$data/pulse/pulse-history.json"
    echo '{"marker":"editor"}' > "$data/serum/editor.json"
    echo preferences > "$HOME/.config/serum/settings"
}
preserved() {
    grep -Fxq '{"marker":"history"}' "$data/pulse/pulse-history.json"
    grep -Fxq '{"marker":"editor"}' "$data/serum/editor.json"
    grep -Fxq preferences "$HOME/.config/serum/settings"
}
remote() {
    isolate sh "$dist/install.sh" --repo "CoreyRo/$product" --version "v$version"
    test -f "$HOME/downloaded"
}
smoke() {
    test -x "$launcher"
    cmp "$app/install.sh" "$dist/install.sh"
    cmp "$app/$name" "$root/fresh home/.local/opt/$name/$name"
    if [[ $product == Sinus ]]; then
        test -f "$app/.sinus-installed"
        grep -Fxq "Exec=\"$launcher\"" "$data/applications/sinus.desktop"
        grep -Fxq "Icon=$app/assets/Orbit.svg" "$data/applications/sinus.desktop"
        isolate timeout 20 "$launcher" --agent-help worktree > help.json
        python3 -c 'import json; g=json.load(open("help.json")); assert g["schema"]=="pulse.help.v1" and g["topics"]'
    else
        test "$(readlink "$launcher")" = "$app/serum"
        isolate timeout 15 "$launcher" --version > version.txt
        grep -Fxq "Serum $version" version.txt
    fi
    preserved
}

new_home fresh
remote
smoke
echo "PASS $product $version fresh install via simulated gh"

if [[ $product == Sinus ]]; then
    deb=sinus_${version}_amd64.deb
    verify_asset "$dist" "$deb"
    sha256sum "$dist/$deb"
    test "$(dpkg-deb -f "$dist/$deb" Package Version Architecture)" = "Package: sinus
Version: $version
Architecture: amd64"
    for field in Conflicts Replaces; do
        test "$(dpkg-deb -f "$dist/$deb" "$field")" = 'pulse (= 0.2.0)'
    done
    dpkg-deb -x "$dist/$deb" extracted
    test -x extracted/usr/bin/sinus
    for exe in sinus sinus-webview sinus-harness; do
        test -x "extracted/usr/lib/sinus/$exe"
        cmp "$app/$exe" "extracted/usr/lib/sinus/$exe"
    done
    echo 'PASS Debian metadata and extracted payload'
fi

if [[ -n ${3:-} ]]; then
    verify_asset "$previous" install.sh
    verify_asset "$previous" "$archive"
    sha256sum "$previous/install.sh" "$previous/$archive"
else
    # Seed a different executable and obsolete file before inventory creation.
    previous=$root/previous
    mkdir "$previous"
    cp -r "$app" "$product"
    rm -f "$product/.serum-cli-files" "$product/.sinus-installed"
    printf '#!/bin/sh\necho previous\n' > "$product/$name"
    touch "$product/obsolete"
    cp "$dist/install.sh" "$previous/"
    tar -czf "$previous/$archive" "$product"
    (cd "$previous" && sha256sum "$archive" > SHA256SUMS.txt)
    echo 'Using synthetic previous payload with candidate installer'
fi
new_home upgrade
isolate sh "$previous/install.sh" --local "$previous"
test -x "$launcher"
if cmp -s "$app/$name" "$root/fresh home/.local/opt/$name/$name"; then
    echo 'Expected a distinct previous executable' >&2
    exit 1
fi
cp "$app/$name" previous-binary
mkdir broken
cp "$dist/SHA256SUMS.txt" broken/
echo corrupt > "broken/$archive"
if isolate sh "$dist/install.sh" --local "$root/broken"; then
    echo 'Installer accepted a corrupt upgrade' >&2
    exit 1
fi
cmp previous-binary "$app/$name"
test -x "$launcher"
preserved
remote
test ! -e "$app/obsolete"
smoke
echo "PASS $product rejected corrupt upgrade and upgraded via simulated gh"
isolate sh "$dist/install.sh" --local "$dist"
smoke
if [[ $product == Serum ]]; then
    isolate sh "$dist/install.sh" --uninstall
    test ! -e "$app"
    test ! -L "$launcher"
    preserved
fi
echo "PASS $product local reinstall and user data preservation"
