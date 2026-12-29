#!/bin/sh
# Enforce global id uniqueness and the core.* namespace boundary.
set -eu
ROOT=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
SEEN=""
COUNT=0
for manifest in "$ROOT"/plugins/*/*/plugin.json; do
    [ -f "$manifest" ] || continue
    COUNT=$((COUNT + 1))
    dir=$(dirname "$manifest")
    rel=${dir#"$ROOT"/}
    id=$("$ROOT/scripts/manifest-field.sh" "$manifest" id)
    if [ -z "$id" ]; then
        echo "ERROR: missing id in $rel/plugin.json" >&2
        exit 1
    fi
    case "$id" in
        core.*)
            case "$rel" in
                plugins/core/*) ;;
                *) echo "ERROR: core.* id outside plugins/core: $rel ($id)" >&2; exit 1 ;;
            esac
            ;;
        *)
            case "$rel" in
                plugins/core/*) echo "ERROR: non-core id in plugins/core: $rel ($id)" >&2; exit 1 ;;
            esac
            ;;
    esac
    if printf '%s\n' "$SEEN" | grep -qxF "$id"; then
        echo "ERROR: duplicate plugin id: $id" >&2
        exit 1
    fi
    SEEN="$SEEN$id
"
done
if [ "$COUNT" -eq 0 ]; then
    echo "ERROR: no plugins found" >&2
    exit 1
fi
echo "ok: $COUNT plugin id(s) unique and namespace-valid"
