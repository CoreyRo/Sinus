#!/bin/sh
# Install a trusted Sinus release for the current Linux user.
set -eu

usage() {
    echo "Sinus with the Serum IDE · Written in Blood"
    echo "Usage: sh install.sh --repo OWNER/REPO [--version TAG] | --local DIRECTORY"
}

fail() {
    echo "Sinus: $*" >&2
    exit 1
}

repo=
version=latest
local_dir=
while [ "$#" -gt 0 ]; do
    case "$1" in
        -h|--help) usage; exit 0 ;;
        --repo) repo=${2:?Expected OWNER/REPO} ;;
        --version) version=${2:?Expected release tag} ;;
        --local) local_dir=${2:?Expected release directory} ;;
        *) usage >&2; exit 1 ;;
    esac
    shift 2
done

[ "$(uname -m)" = x86_64 ] || fail "The Linux archive requires x86_64."
case "$HOME" in
    /*) ;;
    *) fail "Set HOME to an absolute path." ;;
esac
# The desktop entry uses a quoted absolute executable path.
case "$HOME" in
    *[!a-zA-Z0-9_./\ -]*) fail "Unsupported character in HOME for desktop entry." ;;
esac
opt=$HOME/.local/opt
app=$opt/sinus
bin=$HOME/.local/bin
data_home=${XDG_DATA_HOME:-"$HOME/.local/share"}
case "$data_home" in
    /*) ;;
    *) fail "Set XDG_DATA_HOME to an absolute path." ;;
esac
applications=$data_home/applications
launcher=$bin/sinus
desktop=$applications/sinus.desktop
archive=Sinus-linux-x86_64.tar.gz
legacy_app=$opt/pulse
legacy_launcher=$bin/pulse
legacy_desktop=$applications/pulse.desktop

# Sinus stores history and drafts under the XDG data directory. An upgrade
# replaces the whole application tree, so resolve aliases before staging.
data_path=$(realpath -m -- "$data_home/pulse")
check_data_path() {
    install_path=$(realpath -m -- "$1")
    case "$data_path/" in
        "$install_path/"*) fail "Sinus data overlaps the installation. Choose a different XDG_DATA_HOME." ;;
    esac
    case "$install_path/" in
        "$data_path/"*) fail "Sinus installation is inside the data directory." ;;
    esac
}
check_data_path "$app"
if [ ! -L "$legacy_app" ] && [ -f "$legacy_app/.pulse-installed" ] && [ ! -L "$legacy_app/.pulse-installed" ]; then
    check_data_path "$legacy_app"
else
    legacy_app=
fi

mkdir -p "$opt"
stage=$(mktemp -d "$opt/.sinus.XXXXXXXX")
publishing=no
restore() {
    # A missing staged item has been published. Move it back before restoring
    # any previous item, including when this was a first installation.
    if [ ! -e "$stage/$1" ] && [ -e "$2" ]; then
        mv -T "$2" "$stage/$1" || return 1
    fi
    restore_previous "$1" "$2"
}
restore_previous() {
    if [ -e "$stage/old-$1" ]; then
        mv -T "$stage/old-$1" "$2" || return 1
    fi
}
cleanup() {
    if [ "$publishing" = yes ]; then
        rollback=ok
        restore_previous pulse.desktop "$legacy_desktop" || rollback=failed
        restore_previous pulse-launcher "$legacy_launcher" || rollback=failed
        restore_previous Pulse "$legacy_app" || rollback=failed
        restore sinus.desktop "$desktop" || rollback=failed
        restore launcher "$launcher" || rollback=failed
        restore Sinus "$app" || rollback=failed
        if [ "$rollback" = failed ]; then
            echo "Sinus: Recovery files retained in $stage." >&2
            return 1
        fi
    fi
    rm -rf -- "$stage"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

if [ -n "$local_dir" ]; then
    [ -z "$repo" ] && [ "$version" = latest ] || fail "Use --local alone."
    cp -- "$local_dir/$archive" "$local_dir/SHA256SUMS.txt" "$stage/"
else
    case "$repo" in
        ''|*[!a-zA-Z0-9_./-]*|/*|*/|*/*/*|-*) fail "Specify --repo OWNER/REPO or --local DIRECTORY." ;;
        */*) ;;
        *) fail "Expected --repo OWNER/REPO." ;;
    esac
    command -v gh >/dev/null || fail "Install GitHub CLI (gh) or use --local DIRECTORY."
    set -- --repo "$repo" --dir "$stage" --pattern "$archive" --pattern SHA256SUMS.txt
    if [ "$version" != latest ]; then
        set -- "$@" -- "$version"
    fi
    gh release download "$@"
fi

(
    cd "$stage"
    # Only verify this platform's file, even for a multi-platform manifest.
    awk -v name="$archive" '
        $2 == name || $2 == "*" name {
            if (NF != 2 || length($1) != 64 || $1 ~ /[^0-9a-fA-F]/) exit 1
            print $1 "  " name
            count++
        }
        END { if (count != 1) exit 1 }
    ' SHA256SUMS.txt > checksum || fail "Expected one SHA256 checksum for $archive."
    sha256sum --check checksum

    # Reject links, special files and paths outside the package before extraction.
    LC_ALL=C tar -tzvf "$archive" --numeric-owner --quoting-style=escape > contents
    awk '$0 !~ /^[-d]/ || $6 !~ /^Sinus\// || /\/\.\.(\/|$)/ || /\\/ { exit 1 }' contents ||
        fail "Unexpected archive entry."
    tar -xzf "$archive" --no-same-owner --no-same-permissions
    [ -x Sinus/sinus ] && [ -f Sinus/sinus ] && [ -f Sinus/assets/Orbit.svg ] ||
        fail "Incomplete Sinus package."
    touch Sinus/.sinus-installed
)

mkdir -p "$bin" "$applications"
if [ -e "$app" ] || [ -L "$app" ]; then
    [ ! -L "$app" ] && [ -f "$app/.sinus-installed" ] && [ ! -L "$app/.sinus-installed" ] ||
        fail "Refusing to replace $app."
fi
for file in "$launcher" "$desktop"; do
    if [ -e "$file" ] || [ -L "$file" ]; then
        [ ! -L "$file" ] && [ -f "$file" ] && grep -qxF '# Managed by Sinus installer' "$file" ||
            fail "Refusing to replace $file."
    fi
done

cat > "$stage/launcher" <<'EOF'
#!/bin/sh
# Managed by Sinus installer
cd "$HOME/.local/opt/sinus" || exit 1
exec "$PWD/sinus" "$@"
EOF
chmod 755 "$stage/launcher"
cat > "$stage/sinus.desktop" <<EOF
[Desktop Entry]
# Managed by Sinus installer
Type=Application
Name=Sinus
Exec="$launcher"
Icon=$app/assets/Orbit.svg
Terminal=false
Categories=Development;IDE;
EOF

backup() {
    if [ -e "$2" ]; then
        mv -T "$2" "$stage/old-$1"
    fi
}
publish() {
    backup "$1" "$2"
    mv -T "$stage/$1" "$2"
}
retire_launcher() {
    if [ ! -L "$2" ] && [ -f "$2" ] && grep -qxF '# Managed by Pulse installer' "$2"; then
        backup "$1" "$2"
    fi
}
publishing=yes
publish Sinus "$app"
publish launcher "$launcher"
publish sinus.desktop "$desktop"
# Keep the previous Pulse installation recoverable until every move succeeds.
retire_launcher pulse.desktop "$legacy_desktop"
retire_launcher pulse-launcher "$legacy_launcher"
if [ -n "$legacy_app" ]; then
    backup Pulse "$legacy_app"
fi
publishing=no
echo "Installed Sinus with the Serum IDE at $app. Written in Blood."
case ":${PATH:-}:" in
    *":$bin:"*) echo "Run sinus or open Sinus from your applications menu." ;;
    *) echo "Add $bin to PATH to run sinus from a terminal." ;;
esac
