#!/bin/sh
# Produce a market record draft for one plugin. The caller supplies the exact
# release URLs and (optionally) signs the package descriptor.
set -eu
ROOT=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
DIR=${1:?usage: create-market-record.sh <plugin-dir>}
[ -f "$DIR/plugin.json" ] || DIR="$ROOT/$DIR"
REPO=${2:?usage: create-market-record.sh <plugin-dir> <https-repository-url>}
ARCHIVE_URL=${3:?usage: create-market-record.sh <plugin-dir> <repository-url> <archive-url> <signature-url> [record-out]}
SIGNATURE_URL=${4:?usage: create-market-record.sh <plugin-dir> <repository-url> <archive-url> <signature-url> [record-out]}
OUT=${5:-}
CLI=${NEXPANEL_CLI:-$ROOT/bin/nexpanel}
if [ ! -x "$CLI" ]; then
    "$ROOT/scripts/get-nexpanel.sh"
    CLI=${NEXPANEL_CLI:-$ROOT/bin/nexpanel}
fi
ARGS="--market=official --dir $DIR --repository $REPO --archive-url $ARCHIVE_URL --signature-url $SIGNATURE_URL --key-id ${NEXPANEL_KEY_ID:-nexpanel-2026}"
if [ -n "${NEXPANEL_SIGNING_KEY_FILE:-}" ]; then
    ARGS="$ARGS --key-file $NEXPANEL_SIGNING_KEY_FILE"
fi
if [ -n "$OUT" ]; then
    ARGS="$ARGS --out $OUT"
fi
# shellcheck disable=SC2086
"$CLI" market prepare-publish $ARGS
