#!/bin/sh
# Test, build and validate one plugin directory.
set -eu
ROOT=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
DIR=${1:?usage: build-one.sh <plugin-dir>}
[ -f "$DIR/plugin.json" ] || DIR="$ROOT/$DIR"
[ -f "$DIR/plugin.json" ] || { echo "not a plugin directory: $1" >&2; exit 1; }
CLI=${NEXPANEL_CLI:-$ROOT/bin/nexpanel}
if [ ! -x "$CLI" ]; then
    "$ROOT/scripts/get-nexpanel.sh"
    CLI=${NEXPANEL_CLI:-$ROOT/bin/nexpanel}
fi
ID=$("$ROOT/scripts/manifest-field.sh" "$DIR/plugin.json" id)
VERSION=$("$ROOT/scripts/manifest-field.sh" "$DIR/plugin.json" version)
BUILTIN=""
case "$ID" in
    core.*) BUILTIN="--builtin" ;;
esac
echo "== $ID $VERSION"
# shellcheck disable=SC2086
"$CLI" plugin test --dir "$DIR" $BUILTIN
# shellcheck disable=SC2086
"$CLI" plugin build --release --dir "$DIR" $BUILTIN
PACKAGE="$DIR/dist/$ID-$VERSION.nxp"
[ -f "$PACKAGE" ] || { echo "missing package: $PACKAGE" >&2; exit 1; }
# shellcheck disable=SC2086
"$CLI" plugin validate "$PACKAGE" $BUILTIN
