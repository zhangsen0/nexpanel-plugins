#!/bin/sh
# Build plugins/core/* and copy the runtime snapshot into a core repository.
# Usage: sync-builtins.sh /path/to/nexpanel
set -eu
ROOT=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
CORE=${1:?usage: sync-builtins.sh <core-repo-checkout>}
[ -f "$CORE/go.mod" ] || { echo "not a core checkout: $CORE" >&2; exit 1; }
[ -f "$CORE/builtin-plugins/embed.go" ] || { echo "missing builtin-plugins/embed.go in $CORE" >&2; exit 1; }
CLI=${NEXPANEL_CLI:-$ROOT/bin/nexpanel}
if [ ! -x "$CLI" ]; then
    "$ROOT/scripts/get-nexpanel.sh"
    CLI=${NEXPANEL_CLI:-$ROOT/bin/nexpanel}
fi
for dir in "$ROOT"/plugins/core/*; do
    [ -f "$dir/plugin.json" ] || continue
    id=$("$ROOT/scripts/manifest-field.sh" "$dir/plugin.json" id)
    version=$("$ROOT/scripts/manifest-field.sh" "$dir/plugin.json" version)
    # core.* requires the explicit builtin verifier path.
    "$CLI" plugin test --dir "$dir" --builtin
    "$CLI" plugin build --release --dir "$dir" --builtin
    base=$(basename "$dir")
    target="$CORE/builtin-plugins/$base"
    mkdir -p "$target"
    find "$target" -mindepth 1 -maxdepth 1 ! -name embed.go -exec rm -rf {} +
    cp "$dir/plugin.json" "$dir/module.nvm" "$dir/README.md" "$target/"
    cp -R "$dir/source" "$target/source"
    [ -d "$dir/ui" ] && cp -R "$dir/ui" "$target/ui"
    [ -d "$dir/assets" ] && cp -R "$dir/assets" "$target/assets"
    echo "synced $id $version -> $target"
done
echo "builtin snapshot synchronized into $CORE/builtin-plugins"
