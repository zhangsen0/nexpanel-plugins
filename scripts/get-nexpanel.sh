#!/bin/sh
# Download the pinned NexPanel development CLI for Linux x86_64. Target hosts
# never need this tool; only developers and CI use it to compile/validate the
# plugin packages.
set -eu

ROOT=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
. "$ROOT/.nexpanel-toolchain"

if [ -n "${NEXPANEL_CLI:-}" ]; then
    if [ -x "$NEXPANEL_CLI" ]; then
        echo "using NEXPANEL_CLI=$NEXPANEL_CLI" >&2
        exit 0
    fi
    echo "NEXPANEL_CLI is not executable: $NEXPANEL_CLI" >&2
    exit 1
fi

UNAME_S=$(uname -s)
UNAME_M=$(uname -m)
if [ "$UNAME_S" != "Linux" ] || [ "$UNAME_M" != "x86_64" ]; then
    echo "No pinned CLI binary for $UNAME_S/$UNAME_M; set NEXPANEL_CLI to a locally built nexpanel CLI." >&2
    exit 1
fi

DEST="$ROOT/bin/nexpanel"
ASSET="nexpanel-linux-amd64"
URL="https://github.com/zhangsen0/nexpanel/releases/download/v$NEXPANEL_VERSION/$ASSET"

if [ -x "$DEST" ]; then
    GOT=$(sha256sum "$DEST" | awk '{print $1}')
    if [ "$GOT" = "$NEXPANEL_CLI_LINUX_AMD64_SHA256" ]; then
        echo "using cached $DEST" >&2
        exit 0
    fi
fi

mkdir -p "$ROOT/bin"
TMP="$DEST.tmp.$$"
trap 'rm -f "$TMP"' EXIT INT TERM
echo "downloading $URL" >&2
if command -v curl >/dev/null 2>&1; then
    curl -fsSL --retry 3 --max-time 180 -o "$TMP" "$URL"
elif command -v wget >/dev/null 2>&1; then
    wget -q -O "$TMP" "$URL"
else
    echo "curl or wget is required to download the pinned CLI" >&2
    exit 1
fi

GOT=$(sha256sum "$TMP" | awk '{print $1}')
if [ "$GOT" != "$NEXPANEL_CLI_LINUX_AMD64_SHA256" ]; then
    echo "CLI checksum mismatch: got $GOT, want $NEXPANEL_CLI_LINUX_AMD64_SHA256" >&2
    exit 1
fi
chmod 755 "$TMP"
mv "$TMP" "$DEST"
echo "installed $DEST (NexPanel CLI $NEXPANEL_VERSION)" >&2
