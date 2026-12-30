#!/usr/bin/env python3
"""Update and sign one released plugin in the static official market.

The release workflow has already built, signed and uploaded the .nxp/.sig and
produced a `<plugin-id>-market-record.json` draft. This script merges that
draft into the repository's market metadata, signs the record and index with
the protected release key, and leaves the files ready for the workflow's
validation and commit step.

Only the Python standard library and the OpenSSL CLI are required. The private
key is provided by the caller (normally a temporary file created from the
protected GitHub Actions secret) and is never written to the repository.
"""

from __future__ import annotations

import argparse
import base64
import datetime
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

SEMVER = re.compile(
    r"^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)"
    r"(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$"
)
PLUGIN_ID = re.compile(r"^[a-z0-9][a-z0-9.-]{1,127}$")


def fail(message: str) -> None:
    print("ERROR: " + message, file=sys.stderr)
    raise SystemExit(1)


def canonical(value) -> bytes:
    return json.dumps(
        value, sort_keys=True, ensure_ascii=False, separators=(",", ":")
    ).encode("utf-8")


def read_json(path: Path):
    try:
        with path.open("r", encoding="utf-8") as fh:
            return json.load(fh)
    except FileNotFoundError:
        fail(f"missing file: {path}")
    except Exception as exc:
        fail(f"cannot parse {path}: {exc}")


def write_json(path: Path, value) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(value, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )


def semver_key(version: str):
    match = SEMVER.match(version)
    if not match:
        fail(f"invalid SemVer {version!r}")
    main = tuple(int(part) for part in match.group(1, 2, 3))
    prerelease = match.group(4)
    if prerelease is None:
        return (main, 1, ())
    parts = []
    for part in prerelease[1:].split("."):
        if part.isdigit():
            parts.append((0, int(part)))
        else:
            parts.append((1, part))
    return (main, 0, tuple(parts))


def run_openssl(args: list[str], what: str) -> None:
    try:
        subprocess.run(args, check=True, capture_output=True)
    except FileNotFoundError:
        fail(f"openssl is required for {what}")
    except subprocess.CalledProcessError as exc:
        detail = exc.stderr.decode("utf-8", errors="replace").strip()
        fail(f"{what} failed: {detail or exc}")


def prepare_openssl_key(key_path: str):
    """Return a path OpenSSL can read, plus an optional tempdir to clean up.

    The release secret is normally a PKCS#8 PEM key, but accept the same raw
    Ed25519 seed/private-key encodings as the Go signer and wrap them as PKCS#8
    for OpenSSL. The key is never written to the repository.
    """
    raw = Path(key_path).read_bytes()
    if b"-----BEGIN" in raw:
        return key_path, None
    seed = None
    text = raw.strip()
    alphabet = set(b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=")
    if text and all(byte in alphabet or byte in b"\r\n\t " for byte in text):
        try:
            decoded = base64.b64decode(text, validate=True)
        except Exception:
            decoded = b""
        if len(decoded) in (32, 64):
            seed = decoded[:32]
    if seed is None and len(raw) in (32, 64):
        seed = raw[:32]
    if seed is None:
        fail("signing key must be PKCS#8 PEM, base64 seed/private key, or raw 32/64 bytes")
    tmpdir = tempfile.TemporaryDirectory(prefix="nexpanel-key-")
    pem = Path(tmpdir.name) / "key.pem"
    der = bytes.fromhex("302e020100300506032b657004220420") + seed
    encoded = base64.b64encode(der).decode("ascii")
    lines = [encoded[i : i + 64] for i in range(0, len(encoded), 64)]
    pem.write_text(
        "-----BEGIN PRIVATE KEY-----\n"
        + "\n".join(lines)
        + "\n-----END PRIVATE KEY-----\n",
        encoding="ascii",
    )
    return str(pem), tmpdir


def sign_doc(root: Path, doc, key_path: str, key_id: str, out_path: Path) -> None:
    pub_path = root / "keys" / f"{key_id}.pub.pem"
    if not pub_path.is_file():
        fail(f"public key for key id {key_id!r} is missing: {pub_path}")
    raw = canonical(doc)
    with tempfile.TemporaryDirectory(prefix="nexpanel-sign-") as tmp:
        msg = Path(tmp) / "message"
        sig = Path(tmp) / "signature"
        msg.write_bytes(raw)
        run_openssl(
            [
                "openssl",
                "pkeyutl",
                "-sign",
                "-inkey",
                key_path,
                "-rawin",
                "-in",
                str(msg),
                "-out",
                str(sig),
            ],
            f"sign {out_path}",
        )
        run_openssl(
            [
                "openssl",
                "pkeyutl",
                "-verify",
                "-pubin",
                "-inkey",
                str(pub_path),
                "-rawin",
                "-in",
                str(msg),
                "-sigfile",
                str(sig),
            ],
            f"verify {out_path}",
        )
        signature = sig.read_bytes()
    if len(signature) != 64:
        fail(f"unexpected Ed25519 signature length for {out_path}: {len(signature)}")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(base64.b64encode(signature).decode("ascii") + "\n", encoding="ascii")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", default=str(Path(__file__).resolve().parent.parent))
    parser.add_argument("--id", required=True)
    parser.add_argument("--version", required=True)
    parser.add_argument("--record-draft", required=True)
    parser.add_argument("--category", default="")
    parser.add_argument("--key", required=True)
    parser.add_argument("--key-id", default="nexpanel-2026")
    parser.add_argument("--now", default="")
    args = parser.parse_args()

    if not PLUGIN_ID.match(args.id):
        fail(f"invalid plugin id {args.id!r}")
    if not SEMVER.match(args.version):
        fail(f"invalid version {args.version!r}")

    root = Path(args.root).resolve()
    draft = read_json(Path(args.record_draft))
    if draft.get("id") != args.id:
        fail("release record draft id does not match --id")
    draft_versions = {v.get("version"): v for v in draft.get("versions", [])}
    if args.version not in draft_versions:
        fail(f"release record draft has no version {args.version!r}")

    record_path = root / "plugins" / f"{args.id}.json"
    index_path = root / "index.json"
    categories_path = root / "categories.json"
    index = read_json(index_path)
    categories = read_json(categories_path)
    if index.get("market_id") != "official" or index.get("schema_version") != 1:
        fail("index.json is not an official v1 market index")
    if "plugins" not in index or not isinstance(index["plugins"], list):
        fail("index.json plugins must be a list")
    category_ids = {c.get("id") for c in categories.get("categories", [])}

    existing = read_json(record_path) if record_path.is_file() else None
    if existing is not None and existing.get("id") != args.id:
        fail("existing market record id does not match")

    existing_versions = existing.get("versions", []) if existing else []
    current_versions = [
        v for v in existing_versions if v.get("version") not in draft_versions
    ]
    current_versions.extend(draft_versions.values())
    current_versions.sort(key=lambda v: semver_key(v.get("version", "")), reverse=True)

    record = {
        "schema_version": draft.get("schema_version", 1),
        "id": args.id,
        "name": draft.get("name", ""),
        "description": draft.get("description", ""),
        "author": draft.get("author", ""),
        "repository": draft.get("repository", ""),
        "versions": current_versions,
    }

    entry = next((p for p in index["plugins"] if p.get("id") == args.id), None)
    if entry is not None:
        category = entry.get("category", "")
        if args.category and args.category != category:
            fail(
                f"plugin already uses category {category!r}; refusing to change it to "
                f"{args.category!r}"
            )
    else:
        category = args.category.strip()
    if not category or category not in category_ids:
        fail(
            "new or existing plugin category is missing or unknown; provide --category "
            "using an id from categories.json"
        )

    stable = [v for v in current_versions if v.get("channel") == "stable"]
    beta = [v for v in current_versions if v.get("channel") == "beta"]
    new_entry = {
        "id": args.id,
        "name": record["name"],
        "category": category,
        "record": f"plugins/{args.id}.json",
    }
    if stable:
        new_entry["latest_stable"] = max(
            stable, key=lambda v: semver_key(v["version"])
        )["version"]
    if beta:
        new_entry["latest_beta"] = max(
            beta, key=lambda v: semver_key(v["version"])
        )["version"]

    if entry is not None:
        index["plugins"] = [new_entry if p is entry else p for p in index["plugins"]]
    else:
        index["plugins"].append(new_entry)
    index["plugins"].sort(key=lambda p: p.get("id", ""))
    if args.now:
        index["generated_at"] = args.now
    else:
        index["generated_at"] = datetime.datetime.now(datetime.timezone.utc).strftime(
            "%Y-%m-%dT%H:%M:%SZ"
        )

    openssl_key, key_tmpdir = prepare_openssl_key(args.key)
    try:
        write_json(record_path, record)
        write_json(index_path, index)
        # Every version's market signature covers the complete plugin record
        # file, so adding a new version requires re-signing the record for all
        # existing versions as well as the newly published one.
        for record_version in current_versions:
            ver = record_version.get("version", "")
            if not SEMVER.match(ver):
                fail(f"invalid version {ver!r} in merged record")
            sign_doc(
                root,
                record,
                openssl_key,
                args.key_id,
                root / "signatures" / "plugins" / args.id / f"{ver}.json.sig",
            )
        sign_doc(
            root,
            index,
            openssl_key,
            args.key_id,
            root / "signatures" / "index.json.sig",
        )
    finally:
        if key_tmpdir is not None:
            key_tmpdir.cleanup()
    print(
        f"ok: {args.id} {args.version} category={category} "
        f"latest_stable={new_entry.get('latest_stable', '-')}"
    )


if __name__ == "__main__":
    main()
