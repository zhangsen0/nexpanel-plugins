#!/bin/sh
# Print the id or version from a plugin.json without a JSON parser dependency.
set -eu
FILE=$1
FIELD=$2
case "$FIELD" in
    id|version) ;;
    *) echo "unsupported field: $FIELD" >&2; exit 2 ;;
esac
sed -n "s/^[[:space:]]*\"$FIELD\"[[:space:]]*:[[:space:]]*\"\\([^\"]*\\)\".*/\\1/p" "$FILE" | head -1
