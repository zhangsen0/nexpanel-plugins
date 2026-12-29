#!/bin/sh
# CI quality gate: id rules, per-plugin compile/validate, and JS syntax.
set -eu
ROOT=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
"$ROOT/scripts/check-ids.sh"
"$ROOT/scripts/build-all.sh"
if command -v node >/dev/null 2>&1; then
    for file in "$ROOT"/plugins/*/*/ui/*.js; do
        [ -f "$file" ] || continue
        node --check "$file"
    done
    echo "ok: plugin JavaScript syntax"
else
    echo "node not installed; skipped JavaScript syntax check" >&2
fi
