#!/bin/sh
# Locate a plugin directory by manifest id. Prints an empty string when absent.
set -eu
ROOT=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
ID=${1:-}
if [ -z "$ID" ]; then
    echo "usage: $0 <plugin-id>" >&2
    exit 2
fi
for manifest in "$ROOT"/plugins/*/*/plugin.json; do
    [ -f "$manifest" ] || continue
    got=$(sed -n 's/^[[:space:]]*"id"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$manifest" | head -1)
    if [ "$got" = "$ID" ]; then
        dirname "$manifest"
        exit 0
    fi
done
echo "plugin not found: $ID" >&2
exit 1
