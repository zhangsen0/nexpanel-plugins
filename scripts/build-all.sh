#!/bin/sh
# Run the full fan-out build for every plugin in the monorepo.
set -eu
ROOT=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
"$ROOT/scripts/check-ids.sh"
mkdir -p "$ROOT/dist/packages"
for manifest in "$ROOT"/plugins/*/*/plugin.json; do
    [ -f "$manifest" ] || continue
    dir=$(dirname "$manifest")
    "$ROOT/scripts/build-one.sh" "$dir"
    id=$("$ROOT/scripts/manifest-field.sh" "$dir/plugin.json" id)
    version=$("$ROOT/scripts/manifest-field.sh" "$dir/plugin.json" version)
    cp "$dir/dist/$id-$version.nxp" "$ROOT/dist/packages/"
done
echo "all packages are in $ROOT/dist/packages"
